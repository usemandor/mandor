import { createHash } from 'node:crypto';
import { createServer as createHttpServer } from 'node:http';
import { createServer } from 'node:net';

import { closer, listening, type Closable } from './network-servers.js';

/** What RFC 6455 adds to the key of a handshake before hashing it. */
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export type HandshakeServer = Closable & { url: string };

/**
 * A server that answers every upgrade with a 101, written by hand so it can break the rules of the
 * handshake: `wrong` replaces or adds headers over the ones a good answer carries.
 */
export async function startUpgradingServer(
    wrong: Record<string, string> = {},
): Promise<HandshakeServer> {
    const server = createHttpServer();
    const close = closer(server);

    server.on('upgrade', (request, socket) => {
        const key = request.headers['sec-websocket-key'] ?? '';
        const headers = {
            Upgrade: 'websocket',
            Connection: 'Upgrade',
            'Sec-WebSocket-Accept': createHash('sha1')
                .update(key + GUID)
                .digest('base64'),
            ...wrong,
        };
        const lines = Object.entries(headers).map(([name, value]) => `${name}: ${value}`);

        socket.on('error', () => undefined);
        socket.write(['HTTP/1.1 101 Switching Protocols', ...lines, '', ''].join('\r\n'));
    });

    const port = await listening(server);

    return { url: `ws://127.0.0.1:${String(port)}`, close };
}

/** A server that speaks no HTTP at all: it greets like a mail server to whatever it hears. */
export async function startMailServer(): Promise<HandshakeServer> {
    const server = createServer((socket) => {
        socket.on('error', () => undefined);
        socket.once('data', () => {
            socket.write('220 mail.example ESMTP ready\r\n');
        });
    });
    const close = closer(server);
    const port = await listening(server);

    return { url: `ws://127.0.0.1:${String(port)}`, close };
}
