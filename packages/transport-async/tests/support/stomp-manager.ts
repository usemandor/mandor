import type { OpenConnectionRequest } from '../../src/manager/connection-requests.js';
import { watchManager } from './manager-watch.js';
import { confirming } from './stomp-bench.js';
import { startStompServer, type StompScript } from './stomp-server.js';

export const ID = 'broker';
export const closers: (() => unknown)[] = [];

export async function closeStomp(): Promise<void> {
    for (const close of closers.splice(0).reverse()) {
        await close();
    }
}

/** A manager holding one open connection to a STOMP broker of the test. */
export async function managedStomp(
    script: StompScript = confirming(),
    how: Partial<OpenConnectionRequest> = {},
    baseMs = 5,
) {
    const server = await startStompServer('tcp', script);
    const reconnect = { baseMs, ceilingMs: baseMs, maxAttempts: 3, spread: 0 };
    const watched = watchManager({ reconnect });

    closers.push(
        () => server.close(),
        () => {
            watched.manager.disposeAll();
        },
    );
    await watched.manager.open({
        connectionId: ID,
        transport: 'stomp',
        url: server.url,
        ...how,
    });

    return { ...watched, server };
}
