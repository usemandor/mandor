import { afterEach, describe, expect, it } from 'vitest';

import {
    closeManaged,
    dropAndReturn,
    grantingOnly,
    holdingHeld,
    ID,
    keeping,
    managedBroker,
    subscribedBy,
    subscriptionsOf,
} from '../support/mqtt-manager.js';
import { startEchoServer } from '../support/echo-server.js';
import { watchManager } from '../support/manager-watch.js';
import { waitFor } from '../support/wait-for.js';

afterEach(closeManaged);

describe('the subscriptions of a managed connection', () => {
    it('says a subscription with the QoS the broker granted', async () => {
        const managed = await managedBroker();

        await expect(
            managed.manager.subscribe({ connectionId: ID, destination: 'a', mqtt: { qos: 2 } }),
        ).resolves.toEqual({ mqtt: { qos: 2 } });
        await managed.manager.unsubscribe({ connectionId: ID, destination: 'a' });

        await waitFor(() => {
            expect(subscriptionsOf(managed.records)).toEqual([
                { event: 'a', subscription: 'subscribed', qos: 2 },
                { event: 'a', subscription: 'unsubscribed' },
            ]);
        });
    });

    it('says nobody knows of what the line took unanswered, and does not ask it again', async () => {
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
        expect(subscribedBy(managed.server)[1]).toEqual([]);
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

    it('keeps the one whose end the broker refuses', async () => {
        const managed = await managedBroker((packet, peer) => {
            if (packet.cmd !== 'unsubscribe') {
                return undefined;
            }

            peer.send({ cmd: 'unsuback', messageId: packet.messageId ?? 0, granted: [135] });

            return true;
        });

        await managed.manager.subscribe({ connectionId: ID, destination: 'a' });
        await expect(
            managed.manager.unsubscribe({ connectionId: ID, destination: 'a' }),
        ).rejects.toMatchObject({ reason: 'refused' });
        await dropAndReturn(managed);

        await waitFor(() => {
            expect(subscribedBy(managed.server)[1]).toEqual(['a']);
        });
        expect(subscriptionsOf(managed.records)[1]).toEqual({
            event: 'a',
            subscription: 'unsubscribe-refused',
            reasonCode: 135,
        });
    });

    it('keeps what stood before a second request the broker refused', async () => {
        const managed = await managedBroker(grantingOnly(1, 135));

        await managed.manager.subscribe({ connectionId: ID, destination: 'a', mqtt: { qos: 1 } });
        await expect(
            managed.manager.subscribe({ connectionId: ID, destination: 'a', mqtt: { qos: 2 } }),
        ).rejects.toMatchObject({ reason: 'refused' });
        await dropAndReturn(managed);

        await waitFor(() => {
            expect(managed.server.peers[1]?.received).toMatchObject([
                { cmd: 'connect' },
                { cmd: 'subscribe', subscriptions: [{ topic: 'a', qos: 1 }] },
            ]);
        });
    });

    it('keeps what was being asked again when a second request is refused meanwhile', async () => {
        let subscribes = 0;
        const managed = await managedBroker((packet, peer) => {
            if (packet.cmd !== 'subscribe') {
                return undefined;
            }

            subscribes += 1;

            if (subscribes === 3) {
                peer.send({ cmd: 'suback', messageId: packet.messageId ?? 0, granted: [135] });
            }

            return subscribes === 2 || subscribes === 3 ? true : undefined;
        });

        await managed.manager.subscribe({ connectionId: ID, destination: 'a', mqtt: { qos: 1 } });
        await dropAndReturn(managed);
        await waitFor(() => {
            expect(subscribes).toBe(2);
        });
        await expect(
            managed.manager.subscribe({ connectionId: ID, destination: 'a', mqtt: { qos: 2 } }),
        ).rejects.toMatchObject({ reason: 'refused' });
        await dropAndReturn(managed);

        await waitFor(() => {
            expect(managed.server.peers[2]?.received).toMatchObject([
                { cmd: 'connect' },
                { cmd: 'subscribe', subscriptions: [{ topic: 'a', qos: 1 }] },
            ]);
        });
    });

    it('leaves nothing of a request turned down before it left', async () => {
        const managed = await managedBroker();

        await expect(
            managed.manager.subscribe({ connectionId: ID, destination: 'a/#/b' }),
        ).rejects.toMatchObject({ reason: 'invalid' });
        await expect(
            managed.manager.unsubscribe({ connectionId: ID, destination: 'a/#/b' }),
        ).rejects.toMatchObject({ reason: 'invalid' });
        await managed.manager.subscribe({ connectionId: ID, destination: 'marker' });

        await waitFor(() => {
            expect(subscriptionsOf(managed.records)).toMatchObject([{ event: 'marker' }]);
        });
    });

    it.each(['close', 'dispose'] as const)('says nothing of what %s left waiting', async (how) => {
        const managed = await managedBroker(holdingHeld);
        const asked = managed.manager.subscribe({ connectionId: ID, destination: 'held' });
        const failed = expect(asked).rejects.toMatchObject({ reason: 'connection-lost' });

        await waitFor(() => {
            expect(subscribedBy(managed.server)[0]).toEqual(['held']);
        });

        if (how === 'close') {
            await managed.manager.close({ connectionId: ID });
            await waitFor(() => {
                expect(managed.states.at(-1)?.state).toBe('closed');
            });
        } else {
            managed.manager.disposeAll();
        }

        await failed;

        expect(subscriptionsOf(managed.records)).toEqual([]);
    });

    it('asks for nothing on a connection that is not open', async () => {
        const managed = await managedBroker(keeping(false));

        await managed.manager.close({ connectionId: ID });

        await expect(
            managed.manager.subscribe({ connectionId: ID, destination: 'a' }),
        ).rejects.toThrow();
        await expect(
            managed.manager.unsubscribe({ connectionId: 'nobody', destination: 'a' }),
        ).rejects.toMatchObject({ operation: 'unsubscribe' });
    });

    it('asks for nothing while the line is away', async () => {
        const reconnect = { baseMs: 60_000, ceilingMs: 60_000, maxAttempts: 5, spread: 0 };
        const managed = await managedBroker(undefined, { reconnect });

        managed.server.peers[0]?.cut();
        await waitFor(() => {
            expect(managed.states.at(-1)?.state).toBe('reconnecting');
        });

        await expect(
            managed.manager.subscribe({ connectionId: ID, destination: 'a' }),
        ).rejects.toMatchObject({ name: 'WsClientError' });
    });

    it('says nothing of an answer that arrives while closing', async () => {
        const held: [string, number][] = [];
        const managed = await managedBroker((packet) => {
            if (packet.cmd === 'subscribe' || packet.cmd === 'unsubscribe') {
                held.push([packet.cmd, packet.messageId ?? 0]);

                return true;
            }

            return packet.cmd === 'disconnect';
        });
        const asked = managed.manager.subscribe({ connectionId: ID, destination: 'a' });
        const ended = managed.manager.unsubscribe({ connectionId: ID, destination: 'b' });

        await waitFor(() => {
            expect(held).toHaveLength(2);
        });

        const closed = managed.manager.close({ connectionId: ID });

        for (const [cmd, messageId] of held) {
            const answer = cmd === 'subscribe' ? 'suback' : 'unsuback';

            managed.server.peers[0]?.send({ cmd: answer, messageId, granted: [0] });
        }

        await Promise.all([asked, ended, closed]);

        expect(subscriptionsOf(managed.records)).toEqual([]);
    });

    it('says nothing of what a new line asked again once the connection is closing', async () => {
        const held: number[] = [];
        let subscribes = 0;
        const managed = await managedBroker((packet) => {
            if (packet.cmd === 'subscribe') {
                subscribes += 1;

                if (subscribes > 2) {
                    held.push(packet.messageId ?? 0);

                    return true;
                }

                return undefined;
            }

            return packet.cmd === 'disconnect';
        });

        await managed.manager.subscribe({ connectionId: ID, destination: 'a' });
        await managed.manager.subscribe({ connectionId: ID, destination: 'b' });
        await dropAndReturn(managed);
        await waitFor(() => {
            expect(held).toHaveLength(2);
        });

        const said = subscriptionsOf(managed.records).length;
        const closed = managed.manager.close({ connectionId: ID });
        const [first = 0, second = 0] = held;

        managed.server.peers[1]?.send({ cmd: 'suback', messageId: first, granted: [0] });
        managed.server.peers[1]?.send({ cmd: 'suback', messageId: second, granted: [135] });
        await closed;
        await waitFor(() => {
            expect(managed.states.at(-1)?.state).toBe('closed');
        });

        expect(subscriptionsOf(managed.records)).toHaveLength(said);
    });

    it('subscribes to nothing over a transport without a broker', async () => {
        const server = await startEchoServer();
        const watched = watchManager();

        await watched.manager.open({ connectionId: ID, transport: 'websocket', url: server.url });

        await expect(
            watched.manager.subscribe({ connectionId: ID, destination: 'a' }),
        ).rejects.toMatchObject({ reason: 'unsupported' });

        watched.manager.disposeAll();
        await server.close();
    });
});
