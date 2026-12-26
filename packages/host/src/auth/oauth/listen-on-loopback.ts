import type { Server } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';

import { AuthTokenError } from '@mandor/runner';

export const LOOPBACK_HOST = '127.0.0.1';

/** How long a port that is taken is given to come back, and how often it is asked for. */
const PORT_WAIT_MS = 1_000;
const PORT_RETRY_MS = 20;

/**
 * Listens on loopback, 0 letting the system pick the port, and answers the one it got. A process
 * being born holds for an instant a copy of every socket of this one, git included, so the port
 * an attempt just gave up can still be taken when the next one asks for it: it is asked for again
 * until it is free. One that stays taken is somebody else's.
 */
export async function listenOnLoopback(server: Server, port: number): Promise<number> {
    const deadline = performance.now() + PORT_WAIT_MS;
    let refusal = await refusalOf(server, port);

    while (refusal?.code === 'EADDRINUSE' && performance.now() < deadline) {
        await sleep(PORT_RETRY_MS);
        refusal = await refusalOf(server, port);
    }

    if (refusal !== null) {
        throw new AuthTokenError(
            'auth-token-failed',
            `cannot listen for the authorization on port ${String(port)}: ${refusal.message}`,
        );
    }

    const address = server.address();

    // A server listening on a TCP port always answers with its address, never a pipe name.
    return typeof address === 'object' && address !== null ? address.port : port;
}

/** Tries once: why the port was refused, or nothing when the server is listening on it. */
function refusalOf(server: Server, port: number): Promise<NodeJS.ErrnoException | null> {
    return new Promise((resolve) => {
        server.once('error', resolve);
        server.listen(port, LOOPBACK_HOST, () => {
            resolve(null);
        });
    });
}
