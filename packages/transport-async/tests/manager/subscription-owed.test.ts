import { afterEach, describe, expect, it } from 'vitest';

import {
    closeManaged,
    dropAndReturn,
    holdingHeld,
    ID,
    keeping,
    managedBroker,
    subscribedBy,
    subscriptionsOf,
} from '../support/mqtt-manager.js';
import type { Broker } from '../support/mqtt-broker.js';
import { confirming } from '../support/stomp-bench.js';
import { closeStomp, managedStomp } from '../support/stomp-manager.js';
import { waitFor } from '../support/wait-for.js';

afterEach(closeManaged);
afterEach(closeStomp);

describe('what a managed connection owes its next line', () => {
    it('says nobody knows of what the line took unanswered, and asks it on the next one', async () => {
        const managed = await managedBroker(holdingHeld);
        const asked = managed.manager.subscribe({ connectionId: ID, destination: 'held' });
        const failed = expect(asked).rejects.toMatchObject({ reason: 'connection-lost' });

        await waitFor(() => {
            expect(subscribedBy(managed.server)[0]).toEqual(['held']);
        });
        await dropAndReturn(managed);
        await failed;

        await waitFor(() => {
            expect(subscriptionsOf(managed.records)).toEqual([
                { event: 'held', subscription: 'unknown' },
            ]);
        });
        await waitFor(() => {
            expect(subscribedBy(managed.server)[1]).toEqual(['held']);
        });
    });

    it('owes the next line what the broker did not answer in time', async () => {
        let asked = 0;
        const managed = await managedBroker(
            (packet) => {
                asked += packet.cmd === 'subscribe' ? 1 : 0;

                return packet.cmd === 'subscribe' && asked === 1;
            },
            { ackTimeoutMs: 100 },
        );

        await expect(
            managed.manager.subscribe({ connectionId: ID, destination: 'slow', mqtt: { qos: 1 } }),
        ).rejects.toMatchObject({ reason: 'timeout' });
        await dropAndReturn(managed);

        await waitFor(() => {
            expect(subscriptionsOf(managed.records)).toEqual([
                { event: 'slow', subscription: 'unknown' },
                { event: 'slow', subscription: 'subscribed', qos: 1, resumed: true },
            ]);
        });
    });

    it('owes the next line what the broker did not answer in time', async () => {
        let asked = 0;
        const managed = await managedBroker(
            (packet) => {
                asked += packet.cmd === 'subscribe' ? 1 : 0;

                return packet.cmd === 'subscribe' && asked === 1;
            },
            { ackTimeoutMs: 100 },
        );

        await expect(
            managed.manager.subscribe({ connectionId: ID, destination: 'slow', mqtt: { qos: 1 } }),
        ).rejects.toMatchObject({ reason: 'timeout' });
        await dropAndReturn(managed);

        await waitFor(() => {
            expect(subscriptionsOf(managed.records)).toEqual([
                { event: 'slow', subscription: 'unknown' },
                { event: 'slow', subscription: 'subscribed', qos: 1, resumed: true },
            ]);
        });
    });

    it('says nobody knows when the broker never answers', async () => {
        const managed = await managedBroker(holdingHeld, { ackTimeoutMs: 100 });

        await expect(
            managed.manager.subscribe({ connectionId: ID, destination: 'held' }),
        ).rejects.toMatchObject({ reason: 'timeout' });
        await expect(
            managed.manager.unsubscribe({ connectionId: ID, destination: 'held' }),
        ).rejects.toMatchObject({ reason: 'timeout' });

        await waitFor(() => {
            expect(subscriptionsOf(managed.records)).toEqual([
                { event: 'held', subscription: 'unknown' },
                { event: 'held', subscription: 'unknown' },
            ]);
        });
    });
});

describe('what a managed connection still has to end on its next line', () => {
    const KEPT = { mqtt: { clientId: 'desk', cleanSession: false } };

    /** The filters each line unsubscribed, by the order the lines were opened in. */
    function endedBy(server: Broker): string[][] {
        return server.peers.map(({ received }) =>
            received.flatMap((packet) =>
                packet.cmd === 'unsubscribe' ? packet.unsubscriptions : [],
            ),
        );
    }

    it.each([
        ['kept the session', true, ['a']],
        ['kept no session', false, []],
    ])('ends what was switched off while away on a broker that %s', async (_, kept, ended) => {
        const managed = await managedBroker(keeping(kept), kept ? KEPT : {});

        await managed.manager.subscribe({ connectionId: ID, destination: 'a' });
        managed.manager.rememberSubscription({ connectionId: ID, destination: 'a' });
        await dropAndReturn(managed);
        await managed.manager.subscribe({ connectionId: ID, destination: 'marker' });

        expect(endedBy(managed.server)[1]).toEqual(ended);
    });

    it('asks nothing of what was switched on again before the line came back', async () => {
        const managed = await managedBroker(keeping(true), KEPT);

        await managed.manager.subscribe({ connectionId: ID, destination: 'a' });
        managed.manager.rememberSubscription({ connectionId: ID, destination: 'a' });
        managed.manager.rememberSubscription({
            connectionId: ID,
            destination: 'a',
            subscription: { destination: 'a' },
        });
        await dropAndReturn(managed);
        await managed.manager.subscribe({ connectionId: ID, destination: 'marker' });

        expect(endedBy(managed.server)[1]).toEqual([]);
        expect(subscribedBy(managed.server)[1]).toEqual(['a', 'marker']);
    });

    it('ends again what went unanswered, until the broker answers', async () => {
        let ends = 0;
        // The first UNSUBSCRIBE is lost with its line, the second is not answered in time.
        const managed = await managedBroker(
            keeping(true, (packet) => {
                ends += packet.cmd === 'unsubscribe' ? 1 : 0;

                return packet.cmd === 'unsubscribe' && ends < 3;
            }),
            { ...KEPT, ackTimeoutMs: 100 },
        );

        await managed.manager.subscribe({ connectionId: ID, destination: 'a' });

        const ended = managed.manager.unsubscribe({ connectionId: ID, destination: 'a' });
        const failed = expect(ended).rejects.toMatchObject({ reason: 'connection-lost' });

        await waitFor(() => {
            expect(endedBy(managed.server)[0]).toEqual(['a']);
        });
        await dropAndReturn(managed);
        await failed;
        await waitFor(() => {
            expect(subscriptionsOf(managed.records).at(-1)).toEqual({
                event: 'a',
                subscription: 'unknown',
                resumed: true,
            });
        });
        await dropAndReturn(managed);
        await waitFor(() => {
            expect(subscriptionsOf(managed.records).at(-1)).toEqual({
                event: 'a',
                subscription: 'unsubscribed',
                resumed: true,
            });
        });
        await dropAndReturn(managed);
        await managed.manager.subscribe({ connectionId: ID, destination: 'marker' });

        expect(endedBy(managed.server)).toEqual([['a'], ['a'], ['a'], []]);
    });

    it('drops the end the broker refuses on a new line, and says it', async () => {
        const managed = await managedBroker(
            keeping(true, (packet, peer) => {
                if (packet.cmd !== 'unsubscribe') {
                    return undefined;
                }

                peer.send({ cmd: 'unsuback', messageId: packet.messageId ?? 0, granted: [135] });

                return true;
            }),
            KEPT,
        );

        await managed.manager.subscribe({ connectionId: ID, destination: 'a' });
        managed.manager.rememberSubscription({ connectionId: ID, destination: 'a' });
        await dropAndReturn(managed);
        await waitFor(() => {
            expect(subscriptionsOf(managed.records).at(-1)).toEqual({
                event: 'a',
                subscription: 'unsubscribe-refused',
                resumed: true,
                reasonCode: 135,
            });
        });
        await dropAndReturn(managed);
        await managed.manager.subscribe({ connectionId: ID, destination: 'marker' });

        expect(endedBy(managed.server)).toEqual([[], ['a'], []]);
    });
});

describe('what a managed STOMP connection owes its next line', () => {
    it('is asked on the next line when this one went before its receipt', async () => {
        let asked = 0;
        const confirm = confirming();
        const { manager, records } = await managedStomp((frame, peer) => {
            asked += frame.startsWith('SUBSCRIBE\n') ? 1 : 0;

            if (frame.startsWith('SUBSCRIBE\n') && asked === 1) {
                peer.hangUp();

                return;
            }

            confirm(frame, peer);
        });

        await expect(
            manager.subscribe({ connectionId: ID, destination: '/queue/a' }),
        ).rejects.toMatchObject({ reason: 'connection-lost' });

        await waitFor(() => {
            expect(records.at(-1)).toMatchObject({
                event: '/queue/a',
                subscription: 'subscribed',
                resumed: true,
            });
        });
    });

    it('has nothing to end on a new line for one switched off while away', async () => {
        const { manager, records, server } = await managedStomp();

        await manager.subscribe({ connectionId: ID, destination: '/queue/a' });
        manager.rememberSubscription({ connectionId: ID, destination: '/queue/a' });
        server.peers[0]?.cut();
        await waitFor(() => {
            expect(server.peers).toHaveLength(2);
            expect(server.frames.filter((frame) => frame.startsWith('CONNECT\n'))).toHaveLength(2);
        });
        await manager.subscribe({ connectionId: ID, destination: '/queue/marker' }).catch(() => 0);

        await waitFor(() => {
            expect(records.at(-1)).toMatchObject({ event: '/queue/marker' });
        });
        expect(server.frames.filter((frame) => frame.startsWith('UNSUBSCRIBE\n'))).toEqual([]);
    });
});
