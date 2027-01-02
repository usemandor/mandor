// The tool of `test-connection-tool.ts` over Socket.IO: acks, events and the closes of a server,
// with `planned-sends.ts` and `stop-rule.ts` deciding what goes and when to stop.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { startSilentServer } from '../../../../../../packages/transport-async/tests/support/network-servers.js';
import { startSocketIoServer } from '../../../../../../packages/transport-async/tests/support/socketio-server.js';
import { waitFor } from '../../../../../../packages/transport-async/tests/support/wait-for.js';
import {
    type ConnectionFixture,
    REPORT,
    running,
    settled,
    startConnectionFixture,
} from '../../support/connection-fixture.js';
import { SECRET } from '../../support/runs.js';

let fixture: ConnectionFixture;
let server: Awaited<ReturnType<typeof startSocketIoServer>>;

beforeEach(async () => {
    fixture = await startConnectionFixture();
    server = await startSocketIoServer();
    await fixture.connection('io', { transport: 'socketio', url: server.url });
});

afterEach(async () => {
    await fixture.stop();
    await server.close();
});

/** A saved message of Socket.IO: its event and its argument, a JSON text. */
function message(event: string, payload: string, extra: object = {}) {
    return { event, payload, payloadType: 'json', schema: '', ...extra };
}

const ACKED = { expectAck: { enabled: true, timeoutMs: 1_000 } };

describe('a test of a Socket.IO connection', () => {
    it('answers each ack beside the event that asked for it', async () => {
        const join = await fixture.saved(
            'join',
            'socketio',
            message('join', '{ "room": "a" }', { ...ACKED, schema: '{"required":["room"]}' }),
        );
        const report = await fixture.test({ id: 'chat/io', send: [join] });

        expect(report).toMatchObject({ opened: true, ended: 'settled' });
        expect(report.sent).toEqual([{ id: join, name: 'join', contract: { result: 'matches' } }]);

        const [sent, ack] = report.frames;

        expect(sent).toMatchObject({ direction: 'out', event: 'join' });
        expect(ack).toMatchObject({ direction: 'in', replyTo: sent?.id });
        expect(ack?.data).toBe('{"room":"a"}');
        await waitFor(() => {
            expect(server.clientCount()).toBe(0);
        });
    });

    it('gives up on an ack that never comes after the time the connection says', async () => {
        server.ignore('join');
        await fixture.connection('quick', {
            transport: 'socketio',
            url: server.url,
            socketio: { ackTimeoutMs: 200 },
        });
        const join = await fixture.saved('join', 'socketio', message('join', '1', ACKED));
        const report = await fixture.test({ id: 'chat/quick', send: [join] });

        expect(report.frames.at(-1)).toMatchObject({ direction: 'in', timedOut: true });
        expect(report.ended).toBe('settled');
    });

    it('fails a test whose connection dropped with an ack still to come', async () => {
        server.ignore('join');

        const join = await fixture.saved('join', 'socketio', message('join', '1', ACKED));
        const running = fixture.test({ id: 'chat/io', send: [join] });

        await waitFor(() => {
            expect(server.receivedArgs()).toHaveLength(1);
        });
        server.cutClients();

        const report = await running;

        expect(report).toMatchObject({ ended: 'closed', failure: 'ack', passed: false });
        expect(report.frames.at(-1)).toMatchObject({ direction: 'in', lost: true });
    });

    /** Socket.IO gives no reason with it: a server done with a client has no other way to say no. */
    it('does not pass when the server puts the client out before answering', async () => {
        server.ignore('ping');

        const ping = await fixture.saved('ping', 'socketio', message('ping', '1'));
        const running = fixture.test({ id: 'chat/io', send: [ping] });

        await waitFor(() => {
            expect(server.receivedArgs()).toHaveLength(1);
        });
        server.kickClients();

        await expect(running).resolves.toMatchObject({
            ended: 'closed',
            passed: false,
            failure: 'closed',
        });
    });

    it('waits for the event it was asked to wait for', async () => {
        const ping = await fixture.saved('ping', 'socketio', message('ping', '1'));
        const run = fixture.session.json(
            'test_connection',
            { id: 'chat/io', send: [ping], waitFor: { event: 'news', messages: 2 } },
            REPORT,
        );

        await waitFor(() => {
            expect(server.receivedArgs()).toHaveLength(1);
        });
        server.broadcast('other', 0);
        server.broadcast('news', 1);
        server.broadcast('news', 2);

        await expect(run).resolves.toMatchObject({ opened: true, ended: 'condition' });
    });

    it('says why a server that refuses the handshake did not let it in', async () => {
        await fixture.connection('out', { transport: 'socketio', url: fixture.cli.origin });

        const report = await fixture.test({ id: 'chat/out' });

        expect(report.opened).toBe(false);
        expect(report.error?.message).not.toBe('');
    });

    it('gives up on a server that never answers', async () => {
        const silent = await startSilentServer();

        await fixture.connection('silent', {
            transport: 'socketio',
            url: `http://127.0.0.1:${String(silent.port)}`,
        });

        const report = await fixture.test({ id: 'chat/silent', timeoutMs: 300 });

        expect(report).toMatchObject({ opened: false, error: { reason: 'timeout' } });
        await expect(silent.held()).resolves.toBe(0);
        await silent.close();
    });

    it('says the server closed it, and keeps what it said before', async () => {
        const bye = await fixture.saved('bye', 'socketio', message('bye', '1'));
        const run = fixture.session.call('test_connection', {
            id: 'chat/io',
            send: [bye],
            waitFor: { messages: 5 },
        });

        await waitFor(() => {
            expect(server.receivedArgs()).toHaveLength(1);
        });
        server.broadcast('news', 'last');
        server.cutClients();

        const report: unknown = JSON.parse((await run).text);

        expect(report).toMatchObject({ opened: true, ended: 'closed' });
    });

    it('says it was the server that disconnected it, which is no drop', async () => {
        const bye = await fixture.saved('bye', 'socketio', message('bye', '1'));
        const run = fixture.session.json(
            'test_connection',
            { id: 'chat/io', send: [bye], waitFor: { messages: 5 } },
            REPORT,
        );

        await waitFor(() => {
            expect(server.receivedArgs()).toHaveLength(1);
        });
        server.kickClients();

        await expect(run).resolves.toMatchObject({
            ended: 'closed',
            closure: { code: 1000, reason: 'io server disconnect' },
        });
    });

    it('stops at 100 frames of a server that floods it', async () => {
        const run = fixture.session.call('test_connection', {
            id: 'chat/io',
            waitFor: { event: 'end' },
        });

        await waitFor(() => {
            expect(server.clientCount()).toBe(1);
        });

        for (let index = 0; index < 300; index += 1) {
            server.broadcast('tick', index);
        }

        const report = JSON.parse((await run).text) as { ended: string; frames: unknown[] };

        expect(report.ended).toBe('max-messages');
        expect(report.frames).toHaveLength(100);
    });

    it('answers no secret, the one the server echoes in its ack included', async () => {
        await fixture.environment([{ name: 'token', value: '', enabled: true, secret: true }]);
        const login = await fixture.saved(
            'login',
            'socketio',
            message('login', '{ "token": "{{token}}" }', ACKED),
        );
        const raw = await fixture.session.call('test_connection', {
            id: 'chat/io',
            send: [login],
        });

        expect(raw.isError, raw.text).toBe(false);
        expect(server.receivedArgs()).toEqual([[{ token: SECRET }]]);
        expect(raw.text).not.toContain(SECRET);
        expect(raw.text).toContain('[redacted]');
    });

    it('closes the socket when the call is cancelled', async () => {
        const before = running();
        const call = new AbortController();
        const waiting = fixture.session.client.callTool(
            {
                name: 'test_connection',
                arguments: { id: 'chat/io', waitFor: { event: 'news' }, timeoutMs: 60_000 },
            },
            { signal: call.signal },
        );

        await waitFor(() => {
            expect(server.clientCount()).toBe(1);
        });
        call.abort();
        await expect(waiting).rejects.toThrow();
        await waitFor(() => {
            expect(server.clientCount()).toBe(0);
        });
        await settled(before);
    });
});
