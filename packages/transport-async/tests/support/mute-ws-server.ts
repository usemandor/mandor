import { createHash } from 'node:crypto';
import { createServer, type IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';

import { closer, listening, type Closable } from './network-servers.js';

/** The suffix RFC 6455 hashes with the key of the client to accept its handshake. */
const ACCEPT_SUFFIX = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

/**
 * Answers the handshake of a client by hand, so what follows on the line is the test's to say,
 * taking the subprotocol it is given for a client that offers one.
 */
export function acceptUpgrade(request: IncomingMessage, socket: Duplex, protocol?: string): void {
    const key = String(request.headers['sec-websocket-key']);
    const accept = createHash('sha1').update(`${key}${ACCEPT_SUFFIX}`).digest('base64');
    const taken = protocol === undefined ? [] : [`Sec-WebSocket-Protocol: ${protocol}`];

    socket.write(
        [
            'HTTP/1.1 101 Switching Protocols',
            'Upgrade: websocket',
            'Connection: Upgrade',
            `Sec-WebSocket-Accept: ${accept}`,
            ...taken,
            '',
            '',
        ].join('\r\n'),
    );
}

/**
 * A WebSocket server that opens the line and then hears nothing: a closing frame gets no answer,
 * as on a link that died after it opened.
 */
export async function startMuteWsServer(): Promise<Closable & { url: string }> {
    const server = createServer();

    server.on('upgrade', (request, socket) => {
        // Node stops listening to the line it hands over, and a client may reset it.
        socket.on('error', () => undefined);
        acceptUpgrade(request, socket);
        socket.resume();
    });

    const close = closer(server);
    const port = await listening(server);

    return { url: `ws://127.0.0.1:${String(port)}`, close };
}
