import { createServer } from 'node:http';
import type { Duplex } from 'node:stream';

import { closer, listening, type Closable } from './network-servers.js';
import { acceptUpgrade } from './mute-ws-server.js';

export type RawWsServer = Closable & {
    url: string;
    /** Puts bytes on the line of every client as they are, frames or not. */
    write: (bytes: Buffer) => void;
};

/** A websocket server that opens the line and writes by hand, so it can write what is no frame. */
export async function startRawWsServer(): Promise<RawWsServer> {
    const server = createServer();
    const lines = new Set<Duplex>();

    server.on('upgrade', (request, socket) => {
        lines.add(socket);
        socket.on('error', () => undefined);
        acceptUpgrade(request, socket);
    });

    const close = closer(server);
    const port = await listening(server);

    return {
        url: `ws://127.0.0.1:${String(port)}`,
        write: (bytes) => {
            for (const line of lines) {
                line.write(bytes);
            }
        },
        close: () => {
            for (const line of lines) {
                line.destroy();
            }

            return close();
        },
    };
}
