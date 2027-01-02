// A server that sends a poll of Socket.IO somewhere else: `stop-redirect.ts` and
// `redirected-error.ts`, in both versions of the protocol.
import { afterEach, describe, expect, it } from 'vitest';

import type { SocketIoVersion } from '../../src/client/socketio-version.js';
import type { Closable } from '../support/network-servers.js';
import { watchManager, type ManagerWatch } from '../support/manager-watch.js';
import {
    startRedirectingServer,
    type RedirectingScript,
    type RedirectingServer,
} from '../support/redirecting-server.js';
import { waitFor } from '../support/wait-for.js';

const opened: Closable[] = [];
const managers: ManagerWatch[] = [];

afterEach(async () => {
    for (const { manager } of managers.splice(0)) {
        manager.disposeAll();
    }

    await Promise.all(opened.splice(0).map((server) => server.close()));
});

async function redirecting(script: RedirectingScript): Promise<RedirectingServer> {
    const server = await startRedirectingServer(script);

    opened.push(server);

    return server;
}

const CREDENTIALS = { Authorization: 'Bearer SECRET', Cookie: 's=1', 'X-Api-Key': 'k' };

/** One open by polling, which never upgrades, and what it ended with. */
async function opening(url: string, version: SocketIoVersion): Promise<[ManagerWatch, unknown]> {
    const watched = watchManager({ reconnect: { baseMs: 5, ceilingMs: 5, maxAttempts: 0 } });

    managers.push(watched);

    const ended = await watched.manager
        .open({
            connectionId: 'gateway',
            transport: 'socketio',
            socketioVersion: version,
            engineTransport: 'polling-only',
            url,
            headers: CREDENTIALS,
        })
        .then(
            () => 'open',
            (error: unknown) => error,
        );

    return [watched, ended];
}

/** A few round trips to the server: a follower still at it would have arrived by then. */
async function roundTrips(url: string): Promise<void> {
    for (let turn = 0; turn < 5; turn += 1) {
        await fetch(`${url}/marker`, { method: 'PUT', redirect: 'manual' });
    }
}

function requestsBesidesMarkers(server: RedirectingServer): number {
    return server.received().filter(({ method }) => method !== 'PUT').length;
}

describe.each<SocketIoVersion>(['v4', 'v2'])(
    'a %s socket whose polling is sent elsewhere',
    (version) => {
        it.each([301, 302, 303, 307, 308])(
            'takes nothing to the other host on a %i',
            async (status) => {
                const other = await redirecting({ status: 404 });
                const server = await redirecting({
                    status,
                    location: () => `${other.url}/taken`,
                });

                const [, error] = await opening(server.url, version);

                expect(error).toMatchObject({
                    reason: 'redirected',
                    answer: expect.stringMatching(
                        new RegExp(`^HTTP ${String(status)}[^]*Location: ${other.url}/taken`, 'u'),
                    ) as string,
                });
                expect(other.received()).toEqual([]);
            },
        );

        it.each<[string, (own: string) => string]>([
            ['relative', () => '/again'],
            ['absolute', (own) => `${own}/again`],
        ])('asks once, and no more, of a %s loop', async (_name, location) => {
            const server = await redirecting({ status: 302, location });

            const [{ manager }, error] = await opening(server.url, version);

            manager.disposeAll();
            await roundTrips(server.url);
            expect(error).toMatchObject({ reason: 'redirected' });
            expect(requestsBesidesMarkers(server)).toBe(1);
        });

        /** The connection is open by then: the drop says where the server wanted it. */
        it('ends an open connection saying so', async () => {
            const other = await redirecting({ status: 404 });
            const server = await redirecting({
                status: 307,
                location: () => `${other.url}/taken`,
                greeting: GREETINGS[version],
            });

            const [{ states }, ended] = await opening(server.url, version);

            expect(ended).toBe('open');
            await waitFor(() => {
                expect(states.at(-1)).toMatchObject({
                    state: 'error',
                    reason: 'redirected',
                    answer: expect.stringContaining(`${other.url}/taken`) as string,
                });
            });
            expect(other.received()).toEqual([]);
        });
    },
);

const SESSION = '0{"sid":"a","upgrades":[],"pingInterval":25000,"pingTimeout":20000}';

/** What lets each client in by polling: v4 asks to join, v2 is joined without asking. */
const GREETINGS: Record<SocketIoVersion, readonly string[]> = {
    v4: [SESSION, '40{"sid":"b"}'],
    v2: [`${String(SESSION.length)}:${SESSION}2:40`],
};
