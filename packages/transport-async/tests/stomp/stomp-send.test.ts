import { describe, expect, it, vi } from 'vitest';

import { WsClientError } from '../../src/client/ws-client-error.js';
import { StompChannel } from '../../src/stomp/stomp-channel.js';
import { StompCommandError } from '../../src/stomp/stomp-command-error.js';
import { StompOutbound } from '../../src/stomp/stomp-outbound.js';
import { StompPublisher } from '../../src/stomp/stomp-publisher.js';
import { StompSettling } from '../../src/stomp/stomp-settling.js';
import { StompUnacked } from '../../src/stomp/stomp-unacked.js';
import {
    accepting,
    confirming,
    headerIn,
    refusing,
    refusingByBody,
    stompBench,
} from '../support/stomp-bench.js';
import type { StompCarrier } from '../support/stomp-server.js';
import { waitFor } from '../support/wait-for.js';

const { broker, watch, opened } = stompBench();

const RECEIPT = { stomp: { receipt: true } };

describe('sending', () => {
    it.each<StompCarrier>(['tcp', 'ws'])(
        'writes destination, content type and headers, and claims nothing, over %s',
        async (carrier) => {
            const server = await broker(confirming(), carrier);
            const { client, messages } = await opened(server.url);

            client.send('{}', {
                event: '/queue/a',
                ack: { id: 'a-1', timeoutMs: 1_000 },
                unsent: vi.fn(),
                delivery: {
                    properties: {
                        contentType: 'application/json',
                        userProperties: [
                            ['k', 'one'],
                            ['k', 'two'],
                        ],
                    },
                },
            });
            await waitFor(() => {
                expect(server.frames).toHaveLength(2);
            });

            expect(server.frames[1]).toBe(
                'SEND\ndestination:/queue/a\ncontent-type:application/json\nk:one\nk:two\n\n{}',
            );
            expect(messages).toEqual([]);
        },
    );

    it('counts the bytes of a binary body, NUL included', async () => {
        const server = await broker(accepting());
        const { client } = await opened(server.url);

        client.send(new Uint8Array([65, 0, 66]), { event: '/queue/a' });

        await waitFor(() => {
            expect(server.heard()).toContain('content-length:3\n\nA\0B\0');
        });
    });

    it('answers the send that asked for a receipt when it arrives', async () => {
        const server = await broker(confirming());
        const { client, messages } = await opened(server.url);

        client.send('x', {
            event: '/queue/a',
            ack: { id: 'a-1', timeoutMs: 1_000 },
            delivery: RECEIPT,
        });
        await waitFor(() => {
            expect(messages).toEqual([
                { kind: 'text', data: '', event: '/queue/a', replyTo: 'a-1' },
            ]);
        });
    });

    it('says nothing of a receipt nobody waits for by name', async () => {
        const server = await broker(confirming());
        const { client, messages, closed } = await opened(server.url);

        client.send('x', { event: '/queue/a', delivery: RECEIPT });
        await waitFor(() => {
            expect(headerIn(server.frames[1], 'receipt')).toBeDefined();
        });
        client.close();
        await closed();

        expect(messages).toEqual([]);
    });

    it('is told as refused by the ERROR that names it', async () => {
        const server = await broker(refusing('SEND', 'not allowed'));
        const { client, messages } = await opened(server.url);

        client.send('x', {
            event: '/queue/a',
            ack: { id: 'a-1', timeoutMs: 1_000 },
            delivery: RECEIPT,
        });
        await waitFor(() => {
            expect(messages).toHaveLength(2);
        });

        expect(messages[1]).toMatchObject({
            replyTo: 'a-1',
            refused: true,
            reason: 'not allowed',
        });
    });

    it('gives the body of an ERROR with no message header as its reason', async () => {
        const server = await broker(refusingByBody('SEND', 'no such queue'));
        const { client, messages } = await opened(server.url);

        client.send('x', {
            event: '/queue/a',
            ack: { id: 'a-1', timeoutMs: 1_000 },
            delivery: RECEIPT,
        });

        await waitFor(() => {
            expect(messages[1]).toMatchObject({ refused: true, reason: 'no such queue' });
        });
    });

    it('says the frame never left when the line went with it', async () => {
        const server = await broker((frame, peer) => {
            accepting()(frame, peer);
            peer.stall();
        });
        const { client, closed } = await opened(server.url);
        const unsent = vi.fn();

        // More than the two systems between the ends keep for a line nobody reads. Windows takes the
        // first writes whole, however big they are: some behind them are left on this side.
        client.send(new Uint8Array(16 * 1024 * 1024), { event: '/queue/a' });

        for (const text of ['one', 'two', 'three', 'last']) {
            await new Promise((resolve) => {
                setImmediate(resolve);
            });
            client.send(text, { event: '/queue/a', unsent: text === 'last' ? unsent : undefined });
        }

        server.peers[0]?.cut();
        await closed();

        expect(unsent).toHaveBeenCalledTimes(1);
    });

    it('refuses a send with no open connection', () => {
        const { client } = watch('stomp://127.0.0.1:1');

        expect(() => {
            client.send('x', { event: '/q' });
        }).toThrow(WsClientError);
    });

    it('refuses a transaction nobody began', async () => {
        const server = await broker(accepting());
        const { client } = await opened(server.url);

        expect(() => {
            client.send('x', { event: '/q', delivery: { stomp: { transaction: 't' } } });
        }).toThrow(StompCommandError);
    });

    it('refuses a line that takes nothing yet, and writes nothing on it', async () => {
        const server = await broker(accepting());
        const channel = new StompChannel(
            new URL(server.url),
            { command: 'CONNECT', headers: [], body: new Uint8Array() },
            {},
            { onFrame: vi.fn(), onError: vi.fn(), onFault: vi.fn(), onClose: vi.fn() },
        );
        const outbound = new StompOutbound(() => channel, 10);
        const settling = new StompSettling(outbound, new StompUnacked());
        const publisher = new StompPublisher(outbound, settling, vi.fn());
        const unsent = vi.fn();

        channel.write({ command: 'SEND', headers: [], body: new Uint8Array() }, unsent);

        expect(() => {
            publisher.publish('x', { event: '/q' });
        }).toThrow(WsClientError);
        expect(unsent).not.toHaveBeenCalled();
        channel.dispose();
    });
});
