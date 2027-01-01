/*
 * A socket that comes back resolves its handshake again (`renew-socket`, over `resolve-socket`):
 * the handlers with the real manager, against a token endpoint, a ticket server and an echo.
 */
import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

import { CHANNELS, type WsStatePush } from '@mandor/ipc';
import { startTokenServer, type FakeTokenServer } from '@mandor/runner/testing/token-server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    startEchoServer,
    type EchoServer,
} from '../../../../../../packages/transport-async/tests/support/echo-server.js';
import { waitFor } from '../../../../../../packages/transport-async/tests/support/wait-for.js';
import { startScriptSockets, type ScriptSockets } from './support/script-sockets.js';

const openExternal = vi.hoisted(() => vi.fn<(url: string) => Promise<void>>());

vi.mock('electron', () => ({
    // No keychain: a token is kept in memory, and nothing is written.
    safeStorage: { isAsyncEncryptionAvailable: () => Promise.resolve(false) },
    shell: { openExternal },
}));

const RECONNECT = { baseMs: 5, ceilingMs: 10, maxAttempts: 2, spread: 0 };

/** A server of tickets that counts them; one asked of `/held` waits for the test to let it go. */
async function ticketServer() {
    const held: ServerResponse[] = [];
    let given = 0;
    const server = createServer((request, response) => {
        given += 1;

        if (request.url === '/held' && given > 1) {
            held.push(response);

            return;
        }

        response.end(`tk-${String(given)}`);
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    return {
        url: `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`,
        asked: () => given,
        close: async () => {
            held.forEach((response) => response.end('late'));
            server.closeAllConnections();
            await new Promise((resolve) => server.close(resolve));
        },
    };
}

/** The header of the handshake is a ticket the script fetches each time it runs. */
function ticketed(url: string, then = '') {
    const source = `const r = await mandor.sendRequest({ url: '${url}' }); mandor.request.headers.set('X-Ticket', r.text()); ${then}`;

    return { scripts: { onBeforeConnect: { source } } };
}

describe('a socket that comes back', () => {
    let sockets: ScriptSockets;
    let echo: EchoServer;
    let tickets: Awaited<ReturnType<typeof ticketServer>>;
    let tokens: FakeTokenServer | undefined;

    beforeEach(async () => {
        sockets = await startScriptSockets();
        echo = await startEchoServer();
        tickets = await ticketServer();
    });

    afterEach(async () => {
        await sockets.stop();
        await echo.close();
        await tickets.close();
        await tokens?.close();
        tokens = undefined;
        openExternal.mockReset();
    });

    function pushes(): WsStatePush[] {
        return sockets.window.sent
            .filter(([channel]) => channel === CHANNELS.wsState)
            .map(([, push]) => push as WsStatePush);
    }

    function opens(): number {
        return sockets.states().filter((state) => state === 'open').length;
    }

    async function dial(template: object, extra: object = {}): Promise<void> {
        await sockets.open({
            transport: 'websocket',
            template: { url: echo.url, ...template },
            reconnect: RECONNECT,
            ...extra,
        });
        await waitFor(() => {
            expect(opens()).toBe(1);
        });
    }

    /** Hangs up and waits for the socket to be back. */
    async function dropAndReturn(): Promise<void> {
        const before = opens();

        echo.closeClients(4000);
        await waitFor(() => {
            expect(opens()).toBe(before + 1);
        });
    }

    /** A token server whose tokens run out at once, numbered as they are given. */
    async function shortLivedTokens(): Promise<FakeTokenServer> {
        let given = 0;

        tokens = await startTokenServer(() => {
            given += 1;

            return {
                body: {
                    access_token: `token-${String(given)}`,
                    token_type: 'Bearer',
                    expires_in: 1,
                },
            };
        });

        return tokens;
    }

    it('asks for a new token once the one it opened with ran out', async () => {
        const { origin } = await shortLivedTokens();

        await dial({
            auth: {
                type: 'oauth2-client-credentials',
                tokenUrl: `${origin}/token`,
                clientId: 'client',
                clientSecret: 's3cret',
                clientAuth: 'basic',
            },
        });
        expect(echo.lastHeaders()['authorization']).toBe('Bearer token-1');

        await dropAndReturn();

        expect(echo.lastHeaders()['authorization']).toBe('Bearer token-2');
    });

    it('never opens the browser to sign in again: the try fails and says why', async () => {
        const { origin } = await shortLivedTokens();

        openExternal.mockImplementation(async (url) => {
            const asked = new URL(url).searchParams;
            const back = new URL(asked.get('redirect_uri') ?? '');

            back.searchParams.set('code', 'code-1');
            back.searchParams.set('state', asked.get('state') ?? '');
            await fetch(back);
        });
        await dial({
            auth: {
                type: 'oauth2-code-pkce',
                authorizationUrl: `${origin}/authorize`,
                tokenUrl: `${origin}/token`,
                clientId: 'client',
            },
        });

        echo.closeClients(4000);
        await waitFor(() => {
            expect(pushes().at(-1)).toMatchObject({ exhausted: true, reason: 'sign-in' });
        });

        expect(openExternal).toHaveBeenCalledTimes(1);
        expect(opens()).toBe(1);
    });

    it('runs onBeforeConnect again before each try, and says so in the activity', async () => {
        await dial({}, ticketed(tickets.url));
        expect(echo.lastHeaders()['x-ticket']).toBe('tk-1');

        await dropAndReturn();
        expect(echo.lastHeaders()['x-ticket']).toBe('tk-2');

        await dropAndReturn();
        expect(echo.lastHeaders()['x-ticket']).toBe('tk-3');
        expect(sockets.notes.filter((note) => note.event === 'onBeforeConnect')).toHaveLength(3);
    });

    it('counts a script that fails on a return as a try, with its reason', async () => {
        await dial(
            {},
            ticketed(tickets.url, "if (r.text() !== 'tk-1') { throw new Error('spent'); }"),
        );

        echo.closeClients(4000);
        await waitFor(() => {
            expect(pushes().at(-1)).toMatchObject({
                state: 'error',
                exhausted: true,
                reason: 'script',
                answer: expect.stringContaining('spent') as unknown,
            });
        });

        expect(tickets.asked()).toBe(3);
        expect(opens()).toBe(1);
        expect(sockets.notes.at(-1)).toMatchObject({ error: { message: 'spent' } });
    });

    it('opens nothing when the person closes while the handshake resolves', async () => {
        await dial({}, ticketed(`${tickets.url}/held`));

        echo.closeClients(4000);
        await waitFor(() => {
            expect(tickets.asked()).toBe(2);
        });
        await sockets.close();

        expect(sockets.states().at(-1)).toBe('closed');
        expect(opens()).toBe(1);
        expect(echo.clientCount()).toBe(0);
    });
});
