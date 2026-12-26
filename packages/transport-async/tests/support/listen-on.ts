import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';

/** How long a port that is taken is given to come back, and how often it is asked for. */
const PORT_WAIT_MS = 10_000;
const PORT_RETRY_MS = 20;

/**
 * Listens on loopback, 0 letting the system pick the port, and answers the one it got. A server
 * that takes the place of another asks for a port just given up, and a process being born, or the
 * outgoing call of another test, can hold it for an instant: it is asked for until it is free.
 */
export async function listenOn(server: Server, port: number): Promise<number> {
    const deadline = performance.now() + PORT_WAIT_MS;
    let refusal = await refusalOf(server, port);

    while (refusal?.code === 'EADDRINUSE' && performance.now() < deadline) {
        // timing-policy: nothing tells when the system gives a port back; it can only be asked.
        await sleep(PORT_RETRY_MS);
        refusal = await refusalOf(server, port);
    }

    if (refusal !== null) {
        throw refusal;
    }

    return (server.address() as AddressInfo).port;
}

/** Tries once: why the port was refused, or nothing when the server is listening on it. */
function refusalOf(server: Server, port: number): Promise<NodeJS.ErrnoException | null> {
    return new Promise((resolve) => {
        server.once('error', resolve);
        server.listen(port, '127.0.0.1', () => {
            server.off('error', resolve);
            resolve(null);
        });
    });
}
