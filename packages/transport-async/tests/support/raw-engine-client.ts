import { afterEach } from 'vitest';

import type { AsyncClientEvents } from '../../src/client/async-client.js';
import type { SocketIoVersion } from '../../src/client/socketio-version.js';
import {
    startRawEngineServer,
    type RawEngineScript,
    type RawEngineServer,
} from './raw-engine-server.js';
import { openedSocketIoClient, watchSocketIoClient } from './socketio-client-watch.js';

/** How each version is taken into its root namespace. */
const JOIN: Record<SocketIoVersion, RawEngineScript> = {
    v4: { joined: '40{"sid":"s"}' },
    v2: { unasked: '40' },
};

/** A client of each version joined to a server written by hand, both closed after the test. */
export function rawEngineClients() {
    const servers: RawEngineServer[] = [];
    const closers: (() => void)[] = [];

    afterEach(async () => {
        closers.splice(0).forEach((close) => {
            close();
        });
        await Promise.all(servers.splice(0).map((server) => server.close()));
    });

    return async function connected(
        version: SocketIoVersion,
        events: Partial<AsyncClientEvents> = {},
    ) {
        const server = await startRawEngineServer(JOIN[version]);
        const watched = await openedSocketIoClient(
            watchSocketIoClient(server.url, { version, engineTransport: 'websocket-only' }, events),
        );

        servers.push(server);
        closers.push(() => {
            watched.client.dispose();
        });

        return { server, ...watched };
    };
}
