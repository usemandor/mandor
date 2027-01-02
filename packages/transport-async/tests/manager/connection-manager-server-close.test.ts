import { once } from 'node:events';
import type { AddressInfo } from 'node:net';

import { afterEach, describe, expect, it } from 'vitest';
import { WebSocketServer } from 'ws';

import { startEchoServer } from '../support/echo-server.js';

import { startClosingWsServer } from '../support/closing-ws-server.js';
import { GRAPHQL, timelineOf } from '../support/graphql-manager.js';
import { watchManager, type ManagerWatch } from '../support/manager-watch.js';
import type { Closable } from '../support/network-servers.js';
import { waitFor } from '../support/wait-for.js';

let server: Closable | undefined;
let watched: ManagerWatch | undefined;

afterEach(async () => {
    watched?.manager.disposeAll();
    await server?.close();
    server = undefined;
    watched = undefined;
});

/** Its socket closes underneath while the connection still reads as open: nothing may be written. */
describe('a GraphQL connection whose server asked it to go', () => {
    it('refuses an operation it cannot write, and loses no operation it never started', async () => {
        const closing = await startClosingWsServer({
            protocol: 'graphql-transport-ws',
            greeting: '{"type":"connection_ack"}',
            closeAfter: 1,
        });

        server = closing;
        watched = watchManager();
        await watched.manager.open({ ...GRAPHQL, url: closing.url });
        await waitFor(() => {
            expect(closing.answered()).toBe(true);
        });

        await expect(
            watched.manager.startOperation({
                connectionId: 'api',
                operationId: 'never-left',
                payload: { query: 'subscription { tick }' },
            }),
        ).rejects.toThrow();
        await closing.close();
        server = undefined;
        await waitFor(() => {
            expect(watched?.states.at(-1)?.state).not.toBe('open');
        });

        expect(timelineOf(watched)).not.toContain('out lost never-left');
    });

    /** The deadline of a silent operation lands in a timer: a stop written then would throw there. */
    it('gives up a silent operation whose deadline passes, without telling a server that is gone', async () => {
        const closing = await startClosingWsServer({
            protocol: 'graphql-transport-ws',
            greeting: '{"type":"connection_ack"}',
            closeAfter: 2,
        });

        server = closing;
        watched = watchManager();
        await watched.manager.open({ ...GRAPHQL, url: closing.url });

        const failure = await watched.manager
            .startOperation({
                connectionId: 'api',
                operationId: 'silent-late',
                payload: { query: '{ hello }' },
                silent: true,
                timeoutMs: 50, // timing-policy: the answer deadline is the rule under test
            })
            .catch((error: unknown) => error);

        expect(closing.answered()).toBe(true);
        expect(failure).toMatchObject({ name: 'OperationError', reason: 'timeout' });
    });
});

/** A drop says why only when Mandor itself cut the line: a server that hung up has no cause. */
describe('the push of a socket that dropped', () => {
    const RETRY = { baseMs: 5, ceilingMs: 10, maxAttempts: 1, spread: 0 };
    const WS = { transport: 'websocket', connectionId: 'gateway' } as const;

    function firstRetry(): ManagerWatch['states'][number] | undefined {
        return watched?.states.find((push) => push.state === 'reconnecting');
    }

    it('names the keepalive when the pong never came', async () => {
        const mute = new WebSocketServer({ host: '127.0.0.1', port: 0, autoPong: false });

        await once(mute, 'listening');
        server = {
            close: () =>
                new Promise((resolve) => {
                    mute.close(() => {
                        resolve();
                    });
                }),
        };
        watched = watchManager({ reconnect: RETRY });

        const { port } = mute.address() as AddressInfo;

        await watched.manager.open({
            ...WS,
            url: `ws://127.0.0.1:${String(port)}`,
            keepalive: { intervalMs: 20, pongTimeoutMs: 40 },
        });
        await waitFor(() => {
            expect(firstRetry()).toBeDefined();
        });

        expect(firstRetry()).toMatchObject({ reason: 'keepalive' });
    });

    it('names the limit when a message past it arrived', async () => {
        const echo = await startEchoServer();

        server = echo;
        watched = watchManager({ reconnect: RETRY });
        await watched.manager.open({ ...WS, url: echo.url, maximumMessageSizeBytes: 16 });
        echo.broadcastText('x'.repeat(64));
        await waitFor(() => {
            expect(firstRetry()).toBeDefined();
        });

        expect(firstRetry()).toMatchObject({ reason: 'too-large' });
    });

    it('hands over what the server said last before it says the line went', async () => {
        const echo = await startEchoServer();
        const heard: string[] = [];

        server = echo;
        watched = watchManager({ reconnect: RETRY });
        watched.states.push = (push) => heard.push(push.state);
        watched.batches.push = (push) => heard.push(...push.records.map(({ data }) => data));
        await watched.manager.open({ ...WS, url: echo.url });
        echo.broadcastText('last words');
        echo.closeClients(4000);
        await waitFor(() => {
            expect(heard).toContain('closed');
        });

        expect(heard.indexOf('last words')).toBeGreaterThan(-1);
        expect(heard.indexOf('last words')).toBeLessThan(heard.indexOf('closed'));
    });

    it('names nothing when the server hung up', async () => {
        const echo = await startEchoServer();

        server = echo;
        watched = watchManager({ reconnect: RETRY });
        await watched.manager.open({ ...WS, url: echo.url });
        echo.closeClients(4000);
        await waitFor(() => {
            expect(firstRetry()).toBeDefined();
        });

        expect(firstRetry()).not.toHaveProperty('reason');
    });
});
