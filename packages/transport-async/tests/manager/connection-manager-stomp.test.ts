import { afterEach, describe, expect, it } from 'vitest';

import { WsClientError } from '../../src/client/ws-client-error.js';
import { ConnectionManagerError } from '../../src/manager/connection-manager-error.js';
import type { OpenConnectionRequest } from '../../src/manager/connection-requests.js';
import { StompCommandError } from '../../src/stomp/stomp-command-error.js';
import { accepting, confirming, headerIn, messageFrame, refusing } from '../support/stomp-bench.js';
import { startStompServer, type StompScript } from '../support/stomp-server.js';
import { watchManager } from '../support/manager-watch.js';
import { waitFor } from '../support/wait-for.js';

const ID = 'broker';
const closers: (() => unknown)[] = [];

afterEach(async () => {
    for (const close of closers.splice(0).reverse()) {
        await close();
    }
});

async function managed(
    script: StompScript = confirming(),
    how: Partial<OpenConnectionRequest> = {},
    baseMs = 5,
) {
    const server = await startStompServer('tcp', script);
    const reconnect = { baseMs, ceilingMs: baseMs, maxAttempts: 3, spread: 0 };
    const watched = watchManager({ reconnect });

    closers.push(
        () => server.close(),
        () => {
            watched.manager.disposeAll();
        },
    );
    await watched.manager.open({
        connectionId: ID,
        transport: 'stomp',
        url: server.url,
        ...how,
    });

    return { ...watched, server };
}

describe('a managed STOMP subscription', () => {
    it.each([
        ['subscribed', confirming()],
        ['unconfirmed', accepting()],
    ])('is said %s by what the server answers', async (outcome, script) => {
        const { manager, records } = await managed(script, { ackTimeoutMs: 30 });

        await manager.subscribe({ connectionId: ID, destination: '/queue/a' });

        await waitFor(() => {
            expect(records.map(({ event, subscription }) => [event, subscription])).toEqual([
                ['/queue/a', outcome],
            ]);
        });
        // The messages name the subscription by this id: the timeline has to know it.
        expect(records[0]?.subscriptionId).toEqual(expect.any(Number));
    });

    it('is asked for again by itself on a new line, and says so', async () => {
        const { manager, records, server } = await managed();

        await manager.subscribe({
            connectionId: ID,
            destination: '/queue/a',
            stomp: { ack: 'client' },
        });
        server.peers[0]?.cut();

        await waitFor(() => {
            expect(records.at(-1)).toMatchObject({ subscription: 'subscribed', resumed: true });
        });
        const asked = server.frames.filter((frame) => frame.startsWith('SUBSCRIBE\n'));

        expect(asked.map((frame) => headerIn(frame, 'ack'))).toEqual(['client', 'client']);
    });

    it('is asked on the next line when this one went before its receipt', async () => {
        let asked = 0;
        const confirm = confirming();
        const { manager, records } = await managed((frame, peer) => {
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

    it('leaves the refusal of one with its reason, and the sends in flight unknown', async () => {
        const { manager, records } = await managed((frame, peer) => {
            if (!frame.startsWith('SEND\n')) {
                refusing('SUBSCRIBE', 'not allowed')(frame, peer);
            }

            if (frame.startsWith('SUBSCRIBE\n')) {
                peer.hangUp();
            }
        });

        await manager.send({
            connectionId: ID,
            data: 'x',
            event: '/queue/a',
            delivery: { stomp: { receipt: true } },
        });
        await expect(
            manager.subscribe({ connectionId: ID, destination: '/queue/no' }),
        ).rejects.toMatchObject({ reason: 'refused' });

        await waitFor(() => {
            expect(records.some(({ lost }) => lost === true)).toBe(true);
        });
        expect(records).toContainEqual(
            expect.objectContaining({ subscription: 'refused', reason: 'not allowed' }),
        );
        // The ERROR itself, and no send: nobody knows what became of that one.
        expect(records.filter(({ refused }) => refused === true)).toMatchObject([
            { event: 'ERROR' },
        ]);
    });
});

describe('what an ERROR that names no receipt leaves waiting', () => {
    it('is unknown, with the words of the server', async () => {
        const { manager, records } = await managed((frame, peer) => {
            accepting()(frame, peer);

            if (frame.startsWith('SUBSCRIBE\n')) {
                peer.write("ERROR\nmessage:not_found\n\nno exchange 'nowhere'\0");
                peer.hangUp();
            }
        });
        const words = expect.stringContaining("no exchange 'nowhere'") as string;

        await manager.send({
            connectionId: ID,
            data: 'x',
            event: '/queue/a',
            delivery: { stomp: { receipt: true } },
        });
        await expect(
            manager.subscribe({ connectionId: ID, destination: '/exchange/nowhere' }),
        ).rejects.toMatchObject({ reason: 'connection-lost' });

        await waitFor(() => {
            expect(records).toContainEqual(
                expect.objectContaining({ subscription: 'unknown', reason: words }),
            );
        });
        expect(records).toContainEqual(expect.objectContaining({ lost: true, reason: words }));
    });
});

describe('a managed STOMP send', () => {
    it('is linked to the receipt that answers it', async () => {
        const { manager, records } = await managed();

        await manager.send({
            connectionId: ID,
            data: 'on',
            event: '/queue/a',
            delivery: {
                stomp: { receipt: true },
                properties: { headers: [['k', 'v']] },
            },
        });

        await waitFor(() => {
            const [out, reply] = records;

            expect(out).toMatchObject({
                direction: 'out',
                properties: { headers: [['k', 'v']] },
            });
            expect(reply).toMatchObject({ direction: 'in', replyTo: out?.id });
        });
    });

    it('waits for nothing without a receipt, whatever was asked', async () => {
        const { manager, records } = await managed();

        await manager.send({
            connectionId: ID,
            data: 'x',
            event: '/queue/a',
            expectAck: { timeoutMs: 5 },
        });

        await waitFor(() => {
            expect(records).toHaveLength(1);
        });
        expect(records[0]?.id).toBeUndefined();
    });

    it('says the refusal of the one the ERROR names', async () => {
        const { manager, records } = await managed(refusing('SEND', 'not allowed'));

        await manager.send({
            connectionId: ID,
            data: 'x',
            event: '/queue/a',
            delivery: { stomp: { receipt: true } },
        });

        await waitFor(() => {
            expect(records).toContainEqual(
                expect.objectContaining({ refused: true, reason: 'not allowed' }),
            );
        });
    });
});

describe('answering through the manager', () => {
    it('acknowledges a message by what the timeline says of it, inside a transaction', async () => {
        const { manager, records, server } = await managed();

        await manager.subscribe({
            connectionId: ID,
            destination: '/queue/a',
            stomp: { ack: 'client-individual' },
        });

        const asked = server.frames.find((frame) => frame.startsWith('SUBSCRIBE\n'));

        server.peers[0]?.write(
            messageFrame([
                `subscription:${headerIn(asked, 'id') ?? ''}`,
                'message-id:m',
                'ack:a-1',
                'destination:/queue/a',
            ]),
        );
        await waitFor(() => {
            expect(records.at(-1)).toMatchObject({ eventId: 'm', data: 'hi' });
        });

        await manager.transaction({ connectionId: ID, action: 'begin', transaction: 't' });
        await expect(
            manager.acknowledge({
                connectionId: ID,
                messageId: 'm',
                subscription: records.at(-1)?.properties?.subscriptionIds?.[0],
                transaction: 't',
            }),
        ).resolves.toEqual({ confirmed: true });
        await expect(
            manager.transaction({ connectionId: ID, action: 'commit', transaction: 't' }),
        ).resolves.toEqual({ confirmed: true });
    });

    it('refuses a connection it does not hold, one that is no STOMP and one not open', async () => {
        const { manager, server, states } = await managed(confirming(), {}, 60_000);
        const web = await startStompServer('ws');
        const step = { action: 'begin', transaction: 't' } as const;

        closers.push(() => web.close());
        await manager.open({ connectionId: 'plain', transport: 'websocket', url: web.url });

        await expect(
            manager.acknowledge({ connectionId: 'none', messageId: 'm' }),
        ).rejects.toBeInstanceOf(ConnectionManagerError);
        await expect(
            manager.transaction({ connectionId: 'plain', ...step }),
        ).rejects.toBeInstanceOf(StompCommandError);

        server.peers[0]?.cut();
        await waitFor(() => {
            expect(states.at(-1)).toMatchObject({ connectionId: ID, state: 'reconnecting' });
        });
        await expect(manager.transaction({ connectionId: ID, ...step })).rejects.toBeInstanceOf(
            WsClientError,
        );
    });
});
