import { afterEach, describe, expect, it } from 'vitest';
import { WebSocketServer } from 'ws';

import { webSocketLine } from '../../src/stomp/web-socket-line.js';
import { waitFor } from '../support/wait-for.js';

const servers: WebSocketServer[] = [];

afterEach(() => {
    servers.splice(0).forEach((server) => {
        server.clients.forEach((client) => {
            client.terminate();
        });
        server.close();
    });
});

describe('a websocket line', () => {
    it('sends a frame that reads as text as a text message, and any other as binary', async () => {
        const server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
        const got: boolean[] = [];
        let heard = '';

        servers.push(server);
        server.on('connection', (socket) => {
            socket.on('message', (_data, isBinary: boolean) => {
                got.push(isBinary);
            });
            socket.send('a', { binary: false });
            socket.send(Buffer.from('b'), { binary: true });
        });
        await new Promise((resolve) => server.once('listening', resolve));

        const { port } = server.address() as { port: number };
        const line = webSocketLine(
            new URL(`ws://127.0.0.1:${String(port)}`),
            {
                onOpen: () => {
                    line.write(Buffer.from('text\0'));
                    line.write(Uint8Array.of(0xff, 0));
                },
                onBytes: (chunk) => {
                    heard += Buffer.from(chunk).toString();
                },
                onError: () => undefined,
                onClose: () => undefined,
            },
            {},
        );

        await waitFor(() => {
            expect(got).toEqual([false, true]);
            expect(heard).toBe('ab');
        });
        line.dispose();
    });
});
