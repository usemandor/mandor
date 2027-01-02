import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SocketIoVersion } from '../../src/client/socketio-version.js';
import {
    startRawEngineServer,
    type RawEngineScript,
    type RawEngineServer,
} from '../support/raw-engine-server.js';
import { openedSocketIoClient, watchSocketIoClient } from '../support/socketio-client-watch.js';

/** Long enough that a client left waiting for it fails the test instead. */
const HANDSHAKE_CAP_MS = 60_000;

/** How each version is taken into its root namespace. */
const JOIN: Record<SocketIoVersion, RawEngineScript> = {
    v4: { joined: '40{"sid":"s"}' },
    v2: { unasked: '40' },
};

/** The same place in the talk, answered with an empty connect error. */
const BARE_REFUSAL: Record<SocketIoVersion, RawEngineScript> = {
    v4: { joined: '44' },
    v2: { unasked: '44' },
};

const UNREADABLE_HANDSHAKES = ['0zzz', '0{"sid":"a"}', '0null'];

const servers: RawEngineServer[] = [];
const escaped: unknown[] = [];

function keep(error: unknown): void {
    escaped.push(error);
}

async function served(script: RawEngineScript): Promise<RawEngineServer> {
    const server = await startRawEngineServer(script);

    servers.push(server);

    return server;
}

function clientOf(url: string, version: SocketIoVersion) {
    return watchSocketIoClient(url, {
        version,
        engineTransport: 'websocket-only',
        handshakeTimeoutMs: HANDSHAKE_CAP_MS,
    });
}

beforeEach(() => {
    process.on('uncaughtException', keep);
});

afterEach(async () => {
    await Promise.all(servers.splice(0).map((server) => server.close()));
    process.off('uncaughtException', keep);
    escaped.length = 0;
});

describe.each<SocketIoVersion>(['v4', 'v2'])(
    'a %s server that answers what is not it',
    (version) => {
        it.each(UNREADABLE_HANDSHAKES)(
            'ends the attempt on the handshake %s',
            async (handshake) => {
                const server = await served({ handshake });
                const { client, seen } = clientOf(server.url, version);

                client.open();

                await vi.waitFor(() => {
                    expect(client.state).toBe('closed');
                });
                expect(seen.states).toEqual(['connecting', 'error', 'closed']);
                expect(seen.closed).toHaveLength(1);
                expect(escaped).toEqual([]);
            },
        );

        it('ends the attempt on an empty connect error', async () => {
            const server = await served(BARE_REFUSAL[version]);
            const { client, seen } = clientOf(server.url, version);

            client.open();

            await vi.waitFor(() => {
                expect(client.state).toBe('closed');
            });
            expect(seen.closed).toHaveLength(1);
            expect(escaped).toEqual([]);
        });

        it('closes an open connection on an empty connect error', async () => {
            const server = await served(JOIN[version]);
            const { client, seen } = await openedSocketIoClient(clientOf(server.url, version));

            server.say('44');

            await vi.waitFor(() => {
                expect(client.state).toBe('closed');
            });
            expect(seen.closed).toHaveLength(1);
            expect(escaped).toEqual([]);
        });
    },
);
