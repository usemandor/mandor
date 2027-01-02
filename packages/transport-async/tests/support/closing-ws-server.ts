import { createServer } from 'node:http';

import { closer, listening, type Closable } from './network-servers.js';
import { acceptUpgrade } from './mute-ws-server.js';

/** Service restart. */
const RESTART = 1012;

/** A closing frame, RFC 6455: final, opcode 8, two bytes of payload, which are the code. */
function closingFrame(code: number): Buffer {
    return Buffer.from([0x88, 0x02, code >> 8, code & 0xff]);
}

/** A text frame of a short payload, RFC 6455: final, opcode 1, unmasked, under 126 bytes. */
function textFrame(text: string): Buffer {
    const payload = Buffer.from(text, 'utf8');

    return Buffer.concat([Buffer.from([0x81, payload.length]), payload]);
}

/** What the server says before it tells the client to go. */
export type ClosingWsScript = {
    /** The subprotocol the server takes, for a client that offers it. */
    protocol?: string | undefined;
    /** What the server answers the first frame of the client with. */
    greeting?: string | undefined;
    /** How many frames of the client the server reads before it tells it to go; none by default. */
    closeAfter?: number | undefined;
    /** The code it goes with, 1012 by default. */
    code?: number | undefined;
    /** Whether it hangs up behind the closing frame it opens with, as a server that is done does. */
    hangsUp?: boolean | undefined;
};

/**
 * A WebSocket server that opens the line and tells the client to go, with a closing frame, and
 * then holds the line open: the client answers the frame and waits for a hang up that does not
 * come. Until then the socket of the client is closing underneath while the client still reads
 * as open. `answered` is true once the answer reached the server, which is when the socket of
 * the client has already moved on to closing. Closing the server hangs up for good.
 */
export async function startClosingWsServer(
    script: ClosingWsScript = {},
): Promise<Closable & { url: string; answered: () => boolean }> {
    const server = createServer();
    const closeAfter = script.closeAfter ?? 0;
    const closing = closingFrame(script.code ?? RESTART);
    let answered = false;

    server.on('upgrade', (request, socket) => {
        let heard = 0;
        let told = closeAfter === 0;

        acceptUpgrade(request, socket, script.protocol);

        if (told) {
            socket.write(closing);
        }

        if (told && script.hangsUp === true) {
            socket.end();
        }

        socket.on('data', () => {
            heard += 1;
            answered = told;

            if (heard === 1 && script.greeting !== undefined) {
                socket.write(textFrame(script.greeting));
            }

            if (!told && heard >= closeAfter) {
                socket.write(closing);
                told = true;
            }
        });
    });

    const close = closer(server);
    const port = await listening(server);

    return { url: `ws://127.0.0.1:${String(port)}`, close, answered: () => answered };
}
