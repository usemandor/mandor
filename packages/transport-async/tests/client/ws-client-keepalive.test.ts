import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import type { Duplex } from 'node:stream';

import { expect, test, vi } from 'vitest';

import { KeepaliveExpiredError } from '../../src/client/keepalive-expired-error.js';
import { WsClient } from '../../src/client/ws-client.js';
import type { WsClientState } from '../../src/client/ws-client-state.js';

/**
 * A server that completes the websocket handshake and then goes mute: the upgrade is answered,
 * every ping is swallowed, and no pong ever comes back — the line a keepalive has to take for
 * dropped. `greet` writes on the line once it is open.
 */
async function startMuteServer(
    greet: (line: Duplex) => void = () => undefined,
): Promise<{ url: string; close: () => Promise<void> }> {
    const server = createServer();
    const lines = new Set<Duplex>();

    server.on('upgrade', (request, socket) => {
        const key = request.headers['sec-websocket-key'] ?? '';
        const accept = createHash('sha1')
            .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
            .digest('base64');

        lines.add(socket);
        socket.write(
            `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`,
        );
        socket.on('data', () => undefined);
        greet(socket);
        socket.on('close', () => {
            lines.delete(socket);
        });
    });

    await new Promise<void>((resolve) => {
        server.listen(0, '127.0.0.1', resolve);
    });

    const address = server.address();

    if (address === null || typeof address === 'string') {
        throw new Error('mute server is not listening on a TCP port');
    }

    return {
        url: `ws://127.0.0.1:${String(address.port)}`,
        close: async () => {
            for (const line of lines) {
                line.destroy();
            }

            await new Promise<void>((resolve) => {
                server.close(() => {
                    resolve();
                });
            });
        },
    };
}

test('takes a mute line for dropped, says why, and the socket reports the close', async () => {
    const mute = await startMuteServer();
    const states: WsClientState[] = [];
    const errors: { error: unknown; state: WsClientState | undefined }[] = [];
    const client = new WsClient(
        mute.url,
        {
            onState: (state) => {
                states.push(state);
            },
            onMessage: () => undefined,
            onClose: () => undefined,
            onError: (error) => {
                errors.push({ error, state: states.at(-1) });
            },
        },
        { keepalive: { intervalMs: 50, pongTimeoutMs: 100 } },
    );

    client.open();

    await vi.waitFor(
        () => {
            expect(states.at(-1)).toBe('closed');
        },
        { timeout: 5_000 },
    );

    expect(states).toEqual(['connecting', 'open', 'closed']);
    // The cause comes first, while the socket still reads as open: the close that follows is ours.
    expect(errors).toEqual([
        { error: expect.any(KeepaliveExpiredError) as unknown, state: 'open' },
    ]);
    client.dispose();
    await mute.close();
});

/** A text frame of this many bytes, its header first and then a piece at a time. */
async function drip(line: Duplex, size: number, pieces: number): Promise<void> {
    line.write(Buffer.from([0x81, 126, size >> 8, size & 0xff]));

    for (let sent = 0; sent < pieces; sent += 1) {
        // timing-policy: the slowness of the line is the subject.
        await new Promise((resolve) => setTimeout(resolve, 40));
        line.write('x'.repeat(size / pieces));
    }
}

/** The pong waits behind the message: dropping the line then would lose it, and every retry too. */
test('keeps a line whose message takes longer to arrive than a pong may', async () => {
    const slow = await startMuteServer((line) => {
        void drip(line, 1_000, 20);
    });
    const messages: number[] = [];
    const errors: unknown[] = [];
    const client = new WsClient(
        slow.url,
        {
            onState: () => undefined,
            onMessage: ({ data }) => {
                messages.push(data.length);
            },
            onClose: () => undefined,
            onError: (error) => {
                errors.push(error);
            },
        },
        { keepalive: { intervalMs: 50, pongTimeoutMs: 250 } },
    );

    client.open();

    await vi.waitFor(
        () => {
            expect(messages).toEqual([1_000]);
        },
        { timeout: 5_000 },
    );

    expect(errors).toEqual([]);
    client.dispose();
    await slow.close();
});

/** A client that learns its pace after the socket opened has nothing to watch before there is one. */
test('watches nothing when asked to beat before it has an open socket', () => {
    const client = new WsClient(
        'ws://127.0.0.1:1',
        {
            onState: () => undefined,
            onMessage: () => undefined,
            onClose: () => undefined,
            onError: () => undefined,
        },
        {},
    );

    expect(() => {
        client.beat({ intervalMs: 50, pongTimeoutMs: 100 });
    }).not.toThrow();
    expect(client.state).toBe('idle');
});

/** A line may be asked about before its handshake ends, when `ws` refuses to ping. */
test('asks nothing of a line that is not open yet', async () => {
    const mute = await startMuteServer();
    const errors: unknown[] = [];
    const client = new WsClient(
        mute.url,
        {
            onState: () => undefined,
            onMessage: () => undefined,
            onClose: () => undefined,
            onError: (error) => {
                errors.push(error);
            },
        },
        {},
    );

    client.check();
    client.open();
    client.check();

    await vi.waitFor(() => {
        expect(client.state).toBe('open');
    });

    expect(errors).toEqual([]);
    client.dispose();
    await mute.close();
});
