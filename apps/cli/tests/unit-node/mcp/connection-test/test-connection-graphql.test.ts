// The tool of `test-connection-tool.ts` over GraphQL: queries, mutations and subscriptions as
// operations of one socket, against a real server of `graphql-ws`.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    startAckOnlyServer,
    startScriptedServer,
} from '../../../../../../packages/transport-async/tests/support/graphql-scripted-server.js';
import { startGraphqlServer } from '../../../../../../packages/transport-async/tests/support/graphql-server.js';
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
let server: Awaited<ReturnType<typeof startGraphqlServer>>;

beforeEach(async () => {
    fixture = await startConnectionFixture();
    server = await startGraphqlServer();
    await fixture.connection('gql', { transport: 'graphql', url: server.url });
});

afterEach(async () => {
    await fixture.stop();
    await server.close();
});

async function operation(name: string, query: string, variables = ''): Promise<string> {
    return fixture.saved(name, 'operation', { graphql: { query, variables } });
}

describe('a test of a GraphQL connection', () => {
    it('answers the result of each operation it starts', async () => {
        const hello = await operation('hello', '{ hello }');
        const boom = await operation('boom', '{ boom }');
        const count = await operation('count', 'subscription { count }');
        const report = await fixture.test({ id: 'chat/gql', send: [hello, boom, count] });

        expect(report).toMatchObject({ opened: true, ended: 'settled' });

        const data = report.frames
            .filter(({ direction }) => direction === 'in')
            .map((frame) => frame.data)
            .join(' ');

        expect(data).toContain('"world"');
        expect(data).toContain('it broke');
        expect(data).toContain('"count":3');
        await waitFor(() => {
            expect(server.live()).toBe(0);
        });
    });

    it('listens to a subscription that never completes until what it was asked for came', async () => {
        const ticks = await operation('ticks', 'subscription { ticks }');
        const report = await fixture.test({
            id: 'chat/gql',
            send: [ticks],
            waitFor: { messages: 1 },
        });

        expect(report.ended).toBe('condition');
        await waitFor(() => {
            expect(server.live()).toBe(0);
        });
    });

    it('says why an operation could not be sent', async () => {
        const broken = await operation('broken', '{ hello }', '{ nope');
        const report = await fixture.test({ id: 'chat/gql', send: [broken] });

        expect(report.sent[0]?.error).toEqual(expect.any(String));
        expect(report).toMatchObject({ opened: true, ended: 'settled' });
    });

    it('says why a server refused its greeting', async () => {
        const strict = await startGraphqlServer({ accepts: () => false });

        await fixture.connection('strict', { transport: 'graphql', url: strict.url });

        const report = await fixture.test({ id: 'chat/strict' });

        expect(report.opened).toBe(false);
        expect(report.error?.message).not.toBe('');
        await strict.close();
    });

    it('gives up on a server that never answers', async () => {
        const silent = await startSilentServer();

        await fixture.connection('silent', {
            transport: 'graphql',
            url: `ws://127.0.0.1:${String(silent.port)}`,
        });

        const report = await fixture.test({ id: 'chat/silent', timeoutMs: 300 });

        expect(report).toMatchObject({ opened: false, error: { reason: 'timeout' } });
        await expect(silent.held()).resolves.toBe(0);
        await silent.close();
    });

    it('gives up on an operation nobody answers, at "timeoutMs"', async () => {
        const mute = await startAckOnlyServer();

        await fixture.connection('mute', { transport: 'graphql', url: mute.url });
        const hello = await operation('hello', '{ hello }');
        const ticks = await operation('ticks', 'subscription { ticks }');
        const report = await fixture.test({ id: 'chat/mute', send: [hello], timeoutMs: 1_000 });

        expect(report).toMatchObject({ opened: true, ended: 'timeout' });
        expect(report).toMatchObject({ passed: false, failure: 'ack' });

        // A subscription may have nothing to say yet.
        const quiet = await fixture.test({ id: 'chat/mute', send: [ticks], timeoutMs: 1_000 });

        expect(quiet).toMatchObject({ ended: 'timeout', passed: true });
        await mute.close();
    });

    /** How a server of GraphQL turns away who may not ask: it lets them in and closes on the ask. */
    it('does not pass when the server closes instead of answering an operation', async () => {
        const closing = await startScriptedServer('graphql-transport-ws', (socket) => {
            socket.on('message', (data: Buffer) => {
                if (data.toString('utf8').includes('connection_init')) {
                    socket.send('{"type":"connection_ack"}');

                    return;
                }

                socket.close(4401, 'Unauthorized');
            });
        });

        await fixture.connection('closing', { transport: 'graphql', url: closing.url });
        const ticks = await operation('ticks', 'subscription { ticks }');
        const report = await fixture.test({ id: 'chat/closing', send: [ticks] });

        expect(report).toMatchObject({ ended: 'closed', closure: { code: 4401 } });
        expect(report).toMatchObject({ passed: false, failure: 'closed' });
        await closing.close();
    });

    it('says the server closed it in the middle of a subscription', async () => {
        const ticks = await operation('ticks', 'subscription { ticks }');
        const run = fixture.session.call('test_connection', {
            id: 'chat/gql',
            send: [ticks],
            waitFor: { messages: 5 },
        });

        await waitFor(() => {
            expect(server.started()).toBe(1);
        });
        server.closeClients(1011, 'maintenance');

        expect(JSON.parse((await run).text)).toMatchObject({
            opened: true,
            ended: 'closed',
            closure: { code: 1011 },
        });
    });

    it('stops at 100 messages of a subscription that floods it', async () => {
        const flood = await startScriptedServer('graphql-transport-ws', (socket) => {
            socket.on('message', (data: Buffer) => {
                const sent = JSON.parse(data.toString('utf8')) as { type: string; id?: string };
                const next = { id: sent.id, type: 'next', payload: { data: { count: 1 } } };
                const answers = sent.type === 'subscribe' ? 500 : 0;

                if (sent.type === 'connection_init') {
                    socket.send('{"type":"connection_ack"}');
                }

                for (let index = 0; index < answers; index += 1) {
                    socket.send(JSON.stringify(next));
                }
            });
        });

        await fixture.connection('flood', { transport: 'graphql', url: flood.url });
        const count = await operation('count', 'subscription { count }');
        const report = await fixture.test({
            id: 'chat/flood',
            send: [count],
            waitFor: { messages: 100 },
        });

        expect(report).toMatchObject({ ended: 'condition', passed: true });
        expect(report.frames.filter(({ message }) => message === 'next')).toHaveLength(100);
        await flood.close();
    });

    /** Lines that are no message have a ceiling of their own, so nothing grows without end. */
    it('stops at 200 lines that are no message', async () => {
        const flood = await startScriptedServer('graphql-transport-ws', (socket) => {
            socket.on('message', () => {
                socket.send('{"type":"connection_ack"}');

                for (let index = 0; index < 300; index += 1) {
                    socket.send('{"type":"ping"}');
                }
            });
        });

        await fixture.connection('pings', { transport: 'graphql', url: flood.url });

        const report = await fixture.test({ id: 'chat/pings', waitFor: { messages: 1 } });

        expect(report).toMatchObject({ ended: 'max-messages', failure: 'wait' });
        expect(report.frames).toHaveLength(200);
        await flood.close();
    });

    it('answers no secret, the one a result repeats included', async () => {
        await fixture.environment([{ name: 'token', value: '', enabled: true, secret: true }]);
        const echo = await operation(
            'echo',
            'query($name: String!) { __type(name: $name) { name } }',
            '{ "name": "{{token}}" }',
        );
        const raw = await fixture.session.call('test_connection', { id: 'chat/gql', send: [echo] });

        expect(raw.isError, raw.text).toBe(false);
        expect(raw.text).not.toContain(SECRET);
        expect(raw.text).toContain('[redacted]');
    });

    it('closes the socket when the call is cancelled', async () => {
        const ticks = await operation('ticks', 'subscription { ticks }');
        const before = running();
        const call = new AbortController();
        const waiting = fixture.session.client.callTool(
            {
                name: 'test_connection',
                arguments: {
                    id: 'chat/gql',
                    send: [ticks],
                    waitFor: { messages: 5 },
                    timeoutMs: 60_000,
                },
            },
            { signal: call.signal },
        );

        await waitFor(() => {
            expect(server.started()).toBe(1);
        });
        call.abort();
        await expect(waiting).rejects.toThrow();
        await waitFor(() => {
            expect(server.live()).toBe(0);
        });
        await settled(before);
    });
});
