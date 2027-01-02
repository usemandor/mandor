import type { Socket } from 'node:net';

import { type Connector, WrappedCredentials } from './wrapped-credentials.js';

/** How long a server gets to say what it has against the handshake. */
const LISTEN_MS = 1000;

/** Resolves when the line stays up for that long, and rejects with what took it down. */
function stood(line: Socket): Promise<void> {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(resolve, LISTEN_MS);

        line.once('error', (error) => {
            clearTimeout(timer);
            reject(error);
        });
        line.once('close', () => {
            clearTimeout(timer);
            reject(new Error('Socket closed'));
        });
    });
}

/**
 * Hears the server out before anything is written on a line whose handshake is over. In TLS 1.3 the
 * client is done first: a server that then turns it down says why and hangs up, and what was
 * written meanwhile resets the line, which can take its reason along.
 */
export class ListenFirst extends WrappedCredentials {
    protected override wrap(connector: Connector): Connector {
        return {
            waitForReady: () => connector.waitForReady(),
            connect: async (socket) => {
                const connected = await connector.connect(socket);

                await stood(connected.socket);

                return connected;
            },
            getCallCredentials: () => connector.getCallCredentials(),
            destroy: () => {
                connector.destroy();
            },
        };
    }
}
