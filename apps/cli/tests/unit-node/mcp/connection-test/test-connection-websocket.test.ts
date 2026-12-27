// The tool of `test-connection-tool.ts` over a WebSocket: `connection-test.ts`, `socket-opening.ts`,
// `socket-sends.ts` and `watched-socket.ts`, against real servers on the loopback. What it takes
// is `test-input.ts`; a step with no signal of its own is cut by `unless-aborted.ts`.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { startClosingWsServer } from '../../../../../../packages/transport-async/tests/support/closing-ws-server.js';
import { startEchoServer } from '../../../../../../packages/transport-async/tests/support/echo-server.js';
import { startScriptedServer } from '../../../../../../packages/transport-async/tests/support/graphql-scripted-server.js';
import { startMuteWsServer } from '../../../../../../packages/transport-async/tests/support/mute-ws-server.js';
import { startSilentServer } from '../../../../../../packages/transport-async/tests/support/network-servers.js';
import { waitFor } from '../../../../../../packages/transport-async/tests/support/wait-for.js';
import {
    type ConnectionFixture,
    running,
    settled,
    startConnectionFixture,
} from '../../support/connection-fixture.js';
import { SECRET } from '../../support/runs.js';

let fixture: ConnectionFixture;
const closers: (() => Promise<void>)[] = [];

/** Keeps a server to close it after the test, whatever the test did. */
async function served<T extends { close: () => Promise<void> }>(starting: Promise<T>): Promise<T> {
    const server = await starting;

    closers.push(() => server.close());

    return server;
}

beforeEach(async () => {
    fixture = await startConnectionFixture();
});

afterEach(async () => {
    await fixture.stop();

    for (const close of closers.splice(0)) {
        await close();
    }
});

const HELLO = { payload: '{ "hello": "there" } // a comment', payloadType: 'json' };

const SCHEMA = JSON.stringify({ required: ['hello', 'total'] });

describe('a test of a WebSocket connection', () => {
    it('opens it as written, sends in order and answers every frame', async () => {
        const echo = await served(startEchoServer());

        await fixture.connection('echo', {
            url: echo.url,
            headers: [{ enabled: true, key: 'x-team', value: 'payments' }],
        });
        const first = await fixture.saved('first', 'message', { ...HELLO, schema: SCHEMA });
        const second = await fixture.saved('second', 'message', {
            payload: 'bye',
            payloadType: 'text',
        });
        const report = await fixture.test({
            id: 'chat/echo',
            send: [first, second],
            waitFor: { messages: 2 },
        });

        expect(report).toMatchObject({ opened: true, url: echo.url, ended: 'condition' });
        expect(report.sent.map(({ id, contract }) => [id, contract?.result])).toEqual([
            [first, 'differs'],
            [second, undefined],
        ]);
        expect(echo.received()).toEqual(['{ "hello": "there" } ', 'bye']);
        expect(report.frames.map(({ direction }) => direction).toSorted()).toEqual([
            'in',
            'in',
            'out',
            'out',
        ]);
        expect(echo.lastHeaders()['x-team']).toBe('payments');
        expect(echo.live()).toBe(0);
    });

    it('closes as soon as it opened with nothing to send or wait for', async () => {
        const echo = await served(startEchoServer());

        await fixture.connection('echo', { url: echo.url });

        const report = await fixture.test({ id: 'chat/echo' });

        expect(report).toMatchObject({ opened: true, ended: 'settled', frames: [], sent: [] });
        expect(report.closure).toBeUndefined();
        expect(echo.live()).toBe(0);
    });

    it('says why a server that refuses it did not open', async () => {
        await fixture.connection('refused', {
            url: `${fixture.cli.origin.replace('http', 'ws')}/no`,
        });
        await fixture.connection('nobody', { url: 'ws://127.0.0.1:1' });

        const refused = await fixture.test({ id: 'chat/refused' });
        const nobody = await fixture.test({ id: 'chat/nobody' });

        expect(refused).toMatchObject({ opened: false, error: { reason: 'rejected' } });
        expect(nobody).toMatchObject({ opened: false, error: { reason: 'refused' }, sent: [] });
        expect(refused.ended).toBeUndefined();
    });

    it('gives up on a server that never answers, at "timeoutMs"', async () => {
        const silent = await served(startSilentServer());

        await fixture.connection('silent', { url: `ws://127.0.0.1:${String(silent.port)}` });

        const report = await fixture.test({ id: 'chat/silent', timeoutMs: 1_500 });

        expect(report).toMatchObject({ opened: false, error: { reason: 'timeout' } });
        expect(silent.reached()).toBe(1);
        await expect(silent.held()).resolves.toBe(0);
    });

    it('says how a server closed it, even one that never hangs up', async () => {
        const closing = await served(startClosingWsServer({ closeAfter: 1 }));

        await fixture.connection('closing', { url: closing.url });
        const bye = await fixture.saved('bye', 'message', { payload: 'bye', payloadType: 'text' });
        const report = await fixture.test({ id: 'chat/closing', send: [bye] }, 1);

        expect(report).toMatchObject({ opened: true, ended: 'closed', closure: { code: 1012 } });
    });

    it('lets go of a server that never answers its close', async () => {
        const mute = await served(startMuteWsServer());

        await fixture.connection('mute', { url: mute.url });

        await expect(fixture.test({ id: 'chat/mute' }, 1)).resolves.toMatchObject({
            opened: true,
            ended: 'settled',
        });
    });

    it('stops at 100 frames of a server that floods it, and says so', async () => {
        const flood = await served(
            startScriptedServer('', (socket) => {
                socket.on('message', () => {
                    for (let index = 0; index < 500; index += 1) {
                        socket.send(String(index));
                    }
                });
            }),
        );

        await fixture.connection('flood', { url: flood.url });
        const go = await fixture.saved('go', 'message', { payload: 'go', payloadType: 'text' });
        const report = await fixture.test({
            id: 'chat/flood',
            send: [go],
            waitFor: { messages: 100 },
        });

        expect(report.ended).toBe('max-messages');
        expect(report.frames).toHaveLength(100);
        expect(report.frames.at(-1)?.data).toBe('98');
    });

    it('cuts a frame at 8 KB and stops at 64 KB of them', async () => {
        const heavy = await served(
            startScriptedServer('', (socket) => {
                for (let index = 0; index < 20; index += 1) {
                    socket.send('x'.repeat(20_000));
                }
            }),
        );

        await fixture.connection('heavy', { url: heavy.url });

        const report = await fixture.test({ id: 'chat/heavy', waitFor: { messages: 50 } });

        expect(report.ended).toBe('max-bytes');
        expect(report.frames).toHaveLength(8);
        expect(report.frames[0]).toMatchObject({ cut: true, data: 'x'.repeat(8 * 1024) });
    });

    it('answers no secret, the one the server echoes included', async () => {
        const echo = await served(startEchoServer());

        await fixture.environment([{ name: 'token', value: '', enabled: true, secret: true }]);
        await fixture.connection('echo', {
            url: echo.url,
            headers: [{ enabled: true, key: 'authorization', value: 'Bearer {{token}}' }],
        });
        const login = await fixture.saved('login', 'message', {
            payload: '{"token":"{{token}}"}',
            payloadType: 'json',
            schema: '{"properties":{"token":{"type":"integer"}}}',
        });
        const raw = await fixture.session.call('test_connection', {
            id: 'chat/echo',
            send: [login],
        });

        expect(raw.isError, raw.text).toBe(false);
        expect(raw.text).not.toContain(SECRET);
        expect(raw.text).toContain('[redacted]');
        expect(echo.received()).toEqual([`{"token":"${SECRET}"}`]);
        expect(echo.lastHeaders()['authorization']).toBe(`Bearer ${SECRET}`);
    });

    it('takes no secret to a destination the values of the call move', async () => {
        const echo = await served(startEchoServer());

        await fixture.environment([
            { name: 'host', value: 'ws://127.0.0.1:1', enabled: true, secret: false },
            { name: 'token', value: '', enabled: true, secret: true },
            { name: 'pass', value: '', enabled: true, secret: true },
        ]);
        await fixture.connection('echo', {
            url: '{{host}}',
            headers: [{ enabled: true, key: 'authorization', value: 'Bearer {{token}}' }],
        });
        const login = await fixture.saved('login', 'message', {
            payload: '{{pass}}',
            payloadType: 'text',
        });

        const report = await fixture.test({
            id: 'chat/echo',
            variables: { host: echo.url },
            send: [login],
        });

        expect(report).toMatchObject({
            opened: true,
            environment: 'Local',
            secretsOff: 'destination',
            secretsWithheld: ['token', 'pass'],
            secretsHint: expect.stringContaining('environment') as unknown,
        });
        expect(echo.lastHeaders()['authorization']).toBe('Bearer {{token}}');
        expect(echo.received()).toEqual(['{{pass}}']);
    });

    it('closes the socket when the call is cancelled', async () => {
        const silent = await served(startSilentServer());
        const mute = await served(startMuteWsServer());

        await fixture.connection('silent', { url: `ws://127.0.0.1:${String(silent.port)}` });
        await fixture.connection('mute', { url: mute.url });
        const before = running();
        const call = new AbortController();
        const dialing = fixture.session.client.callTool(
            { name: 'test_connection', arguments: { id: 'chat/silent', timeoutMs: 60_000 } },
            { signal: call.signal },
        );

        await waitFor(() => {
            expect(silent.reached()).toBe(1);
        });
        call.abort();
        await expect(dialing).rejects.toThrow();
        await settled(before);

        const listening = new AbortController();
        const waiting = fixture.session.client.callTool(
            {
                name: 'test_connection',
                arguments: { id: 'chat/mute', waitFor: { messages: 1 }, timeoutMs: 60_000 },
            },
            { signal: listening.signal },
        );

        await waitFor(() => {
            expect(running().sockets).toBeGreaterThan(before.sockets);
        });
        listening.abort();
        await expect(waiting).rejects.toThrow();
        // The server that never answers a close keeps its own side of the socket.
        await settled({ ...before, sockets: before.sockets + 1 });
    });

    it('refuses what it cannot send before dialing anything', async () => {
        const echo = await served(startEchoServer());

        await fixture.connection('echo', { url: echo.url });
        const operation = await fixture.saved('query', 'operation', {
            graphql: { query: '{ hello }', variables: '' },
        });
        const call = (input: object) => fixture.session.refusal('test_connection', { ...input });

        await expect(call({ id: 'chat/echo', send: [operation] })).resolves.toContain(
            'a websocket connection sends messages',
        );
        await expect(call({ id: 'chat/echo', send: ['chat/saved/none'] })).resolves.toContain(
            'No saved item',
        );
        await expect(call({ id: 'chat/echo', send: ['payments/orders/a'] })).resolves.toContain(
            'not saved in the workspace of this connection',
        );
        await expect(call({ id: 'chat/echo', waitFor: { event: 'news' } })).resolves.toContain(
            'websocket',
        );
        await expect(call({ id: 'chat/none' })).resolves.toContain('No connection has the id');
        await expect(call({ id: 'payments/none' })).resolves.toContain('Payments');
        expect(echo.accepted()).toBe(0);
    });
});
