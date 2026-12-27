import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocketServer } from 'ws';

import { socketIoDialBench } from '../support/socketio-dial-bench.js';
import { closer, listening, type Closable } from '../support/network-servers.js';
import { watchWsClient } from '../support/ws-client-watch.js';

/** Twenty kilobytes of headers: a session, its tracking and a long policy add up to this. */
const BIG = 'x'.repeat(20 * 1024);

const bench = socketIoDialBench();

afterEach(bench.clear);

async function startWordyServer(): Promise<Closable & { url: string }> {
    const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });

    server.on('headers', (headers) => {
        headers.push(`X-Big: ${BIG}`);
    });
    await new Promise<void>((resolve) => {
        server.on('listening', resolve);
    });

    const address = server.address();

    if (address === null || typeof address === 'string') {
        throw new Error('the test server listens on a port');
    }

    return {
        url: `ws://127.0.0.1:${String(address.port)}`,
        close: () =>
            new Promise<void>((resolve) => {
                for (const client of server.clients) {
                    client.terminate();
                }

                server.close(() => {
                    resolve();
                });
            }),
    };
}

/** A Socket.IO server, v2 clients included, that answers every request with those headers. */
async function startWordySocketIoServer(): Promise<Closable & { url: string }> {
    const http = createServer();
    const server = new Server(http, { allowEIO3: true });
    const close = closer(http);

    server.engine.on('headers', (headers: Record<string, string>) => {
        headers['x-big'] = BIG;
    });

    const port = await listening(http);

    return { url: `http://127.0.0.1:${String(port)}`, close };
}

describe('a server that opens with more headers than Node reads by itself', () => {
    it('is joined by a websocket', async () => {
        const server = await bench.started(startWordyServer());
        const watched = watchWsClient(server.url);

        watched.client.open();

        await expect(
            Promise.race([watched.opened.then(() => 'open'), watched.closed]),
        ).resolves.toBe('open');
        watched.client.dispose();
    });

    it.each([
        ['v4', 'polling-only'],
        ['v4', 'websocket-only'],
        ['v2', 'polling-only'],
        ['v2', 'websocket-only'],
    ] as const)('is joined by Socket.IO %s over %s', async (version, engineTransport) => {
        const server = await bench.started(startWordySocketIoServer());

        await bench.joined(server.url, { version, engineTransport });
    });
});
