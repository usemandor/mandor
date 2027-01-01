import { afterEach, describe, expect, it } from 'vitest';

import {
    closeManaged,
    dropAndReturn,
    grantingOnly,
    ID,
    managedBroker,
    subscribedBy,
    subscriptionsOf,
} from '../support/mqtt-manager.js';
import { waitFor } from '../support/wait-for.js';

afterEach(closeManaged);

describe('the subscriptions of a managed connection on a new line', () => {
    it('asks again on a new line, and says it', async () => {
        const managed = await managedBroker();

        await managed.manager.subscribe({ connectionId: ID, destination: 'a', mqtt: { qos: 1 } });
        await managed.manager.subscribe({ connectionId: ID, destination: 'b' });
        await managed.manager.subscribe({ connectionId: ID, destination: 'c' });
        await managed.manager.unsubscribe({ connectionId: ID, destination: 'c' });
        await dropAndReturn(managed);

        await waitFor(() => {
            expect(subscriptionsOf(managed.records).slice(4)).toEqual([
                { event: 'a', subscription: 'subscribed', qos: 1, resumed: true },
                { event: 'b', subscription: 'subscribed', qos: 0, resumed: true },
            ]);
        });
        expect(subscribedBy(managed.server)).toEqual([
            ['a', 'b', 'c'],
            ['a', 'b'],
        ]);
    });

    it('asks for nothing when the broker kept the session, until it does not', async () => {
        const kept = [false, true, false];
        let lines = 0;
        const managed = await managedBroker(
            (packet, peer) => {
                if (packet.cmd !== 'connect') {
                    return undefined;
                }

                peer.send({ cmd: 'connack', sessionPresent: kept[lines] === true, reasonCode: 0 });
                lines += 1;

                return true;
            },
            { mqtt: { clientId: 'desk', cleanSession: false } },
        );

        await managed.manager.subscribe({ connectionId: ID, destination: 'a' });
        await dropAndReturn(managed);
        await dropAndReturn(managed);

        await waitFor(() => {
            expect(subscribedBy(managed.server)).toEqual([['a'], [], ['a']]);
            expect(
                managed.records.flatMap(({ broker }) =>
                    broker?.kind === 'connected' ? [broker.sessionPresent] : [],
                ),
            ).toEqual([false, true, false]);
        });
    });

    it('drops the one the broker refuses on a new line', async () => {
        const managed = await managedBroker(grantingOnly(1, 135));

        await managed.manager.subscribe({ connectionId: ID, destination: 'a' });
        await dropAndReturn(managed);
        await waitFor(() => {
            expect(subscriptionsOf(managed.records).at(-1)).toEqual({
                event: 'a',
                subscription: 'refused',
                resumed: true,
                reasonCode: 135,
            });
        });
        await dropAndReturn(managed);
        await managed.manager.subscribe({ connectionId: ID, destination: 'z' }).catch(() => 'no');

        expect(subscribedBy(managed.server)).toEqual([['a'], ['a'], ['z']]);
    });

    it('drops the one a poorer broker cannot take on a new line, and says it', async () => {
        let lines = 0;
        const managed = await managedBroker((packet, peer) => {
            if (packet.cmd !== 'connect') {
                return undefined;
            }

            lines += 1;
            peer.send({
                cmd: 'connack',
                sessionPresent: false,
                reasonCode: 0,
                properties: lines === 1 ? {} : { wildcardSubscriptionAvailable: false },
            });

            return true;
        });

        await managed.manager.subscribe({ connectionId: ID, destination: 'a/#' });
        await dropAndReturn(managed);

        await waitFor(() => {
            expect(subscriptionsOf(managed.records).at(-1)).toEqual({
                event: 'a/#',
                subscription: 'refused',
                resumed: true,
            });
        });
    });

    it('asks again on the third line for what the second left unanswered', async () => {
        let asked = 0;
        const managed = await managedBroker((packet) => {
            asked += packet.cmd === 'subscribe' ? 1 : 0;

            return packet.cmd === 'subscribe' && asked === 2;
        });

        await managed.manager.subscribe({ connectionId: ID, destination: 'a' });
        await dropAndReturn(managed);
        await waitFor(() => {
            expect(subscribedBy(managed.server)[1]).toEqual(['a']);
        });
        await dropAndReturn(managed);

        await waitFor(() => {
            expect(subscriptionsOf(managed.records).slice(1)).toEqual([
                { event: 'a', subscription: 'unknown', resumed: true },
                { event: 'a', subscription: 'subscribed', qos: 0, resumed: true },
            ]);
        });
    });

    it('asks again what a kept session never confirmed, and only that', async () => {
        let lines = 0;
        let asked = 0;
        const managed = await managedBroker(
            (packet, peer) => {
                if (packet.cmd === 'connect') {
                    lines += 1;
                    peer.send({ cmd: 'connack', sessionPresent: lines === 3, reasonCode: 0 });

                    return true;
                }

                asked += packet.cmd === 'subscribe' ? 1 : 0;

                // The second line takes the first of its two again and answers nothing else.
                return packet.cmd === 'subscribe' && asked === 4;
            },
            { mqtt: { clientId: 'desk', cleanSession: false } },
        );

        await managed.manager.subscribe({ connectionId: ID, destination: 'a' });
        await managed.manager.subscribe({ connectionId: ID, destination: 'b' });
        await dropAndReturn(managed);
        await waitFor(() => {
            expect(subscriptionsOf(managed.records).at(-1)).toMatchObject({ event: 'a' });
            expect(subscribedBy(managed.server)[1]).toEqual(['a', 'b']);
        });
        await dropAndReturn(managed);

        await waitFor(() => {
            expect(subscribedBy(managed.server)[2]).toEqual(['b']);
        });
    });

    it('asks once for a destination that was asked twice before the broker answered', async () => {
        const held: number[] = [];
        const managed = await managedBroker((packet, peer) => {
            if (packet.cmd !== 'subscribe' || held.length > 1) {
                return undefined;
            }

            held.push(packet.messageId ?? 0);

            if (held.length === 2) {
                const [first = 0, second = 0] = held;

                peer.send({ cmd: 'suback', messageId: first, granted: [135] });
                peer.send({ cmd: 'suback', messageId: second, granted: [1] });
            }

            return true;
        });
        const first = managed.manager.subscribe({ connectionId: ID, destination: 'a' });
        const second = managed.manager.subscribe({
            connectionId: ID,
            destination: 'a',
            mqtt: { qos: 1 },
        });

        await expect(first).rejects.toMatchObject({ reason: 'refused' });
        await second;
        await dropAndReturn(managed);

        await waitFor(() => {
            expect(managed.server.peers[1]?.received).toMatchObject([
                { cmd: 'connect' },
                { cmd: 'subscribe', subscriptions: [{ topic: 'a', qos: 1 }] },
            ]);
        });
    });

    it('keeps the later request when an end asked before it is refused', async () => {
        let ending = 0;
        const managed = await managedBroker((packet, peer) => {
            if (packet.cmd === 'unsubscribe') {
                ending = packet.messageId ?? 0;

                return true;
            }

            if (packet.cmd === 'subscribe' && ending > 0) {
                peer.send({ cmd: 'unsuback', messageId: ending, granted: [135] });
                ending = 0;
            }

            return undefined;
        });

        await managed.manager.subscribe({ connectionId: ID, destination: 'a' });

        const ended = managed.manager.unsubscribe({ connectionId: ID, destination: 'a' });
        const again = managed.manager.subscribe({
            connectionId: ID,
            destination: 'a',
            mqtt: { qos: 2 },
        });

        await expect(ended).rejects.toMatchObject({ reason: 'refused' });
        await again;
        await dropAndReturn(managed);

        await waitFor(() => {
            expect(managed.server.peers[1]?.received).toMatchObject([
                { cmd: 'connect' },
                { cmd: 'subscribe', subscriptions: [{ topic: 'a', qos: 2 }] },
            ]);
        });
    });
});

describe('the subscriptions a managed connection opens with', () => {
    it('asks for them on the first line, and again as resumed on the next', async () => {
        const managed = await managedBroker(undefined, {
            subscriptions: [{ destination: 'a', mqtt: { qos: 1 } }],
        });

        await waitFor(() => {
            expect(subscriptionsOf(managed.records)).toEqual([
                { event: 'a', subscription: 'subscribed', qos: 1 },
            ]);
        });

        await dropAndReturn(managed);

        await waitFor(() => {
            expect(subscriptionsOf(managed.records).slice(1)).toEqual([
                { event: 'a', subscription: 'subscribed', qos: 1, resumed: true },
            ]);
        });
    });

    it('asks on the next line for what was switched while it was away', async () => {
        const managed = await managedBroker();

        await managed.manager.subscribe({ connectionId: ID, destination: 'a' });
        managed.manager.rememberSubscription({ connectionId: ID, destination: 'a' });
        managed.manager.rememberSubscription({
            connectionId: ID,
            destination: 'b',
            subscription: { destination: 'b' },
        });
        await dropAndReturn(managed);

        await waitFor(() => {
            expect(subscribedBy(managed.server)).toEqual([['a'], ['b']]);
        });
    });
});
