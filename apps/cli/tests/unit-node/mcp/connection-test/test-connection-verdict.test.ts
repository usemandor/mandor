// What a test of a connection says passed, as `verdict.ts` judges it over the report of
// `test-report.ts` and what `test-session.ts` opened, sent and heard: the tests of its scripts,
// and what did not happen.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { EXIT_CODE } from '../../../../src/cli/exit-code.js';
import { startGraphqlServer } from '../../../../../../packages/transport-async/tests/support/graphql-server.js';
import { startEchoServer } from '../../../../../../packages/transport-async/tests/support/echo-server.js';
import { startSocketIoServer } from '../../../../../../packages/transport-async/tests/support/socketio-server.js';
import {
    type ConnectionFixture,
    startConnectionFixture,
} from '../../support/connection-fixture.js';
import { runTool } from '../../support/tool-run.js';

let fixture: ConnectionFixture;
let echo: Awaited<ReturnType<typeof startEchoServer>>;

beforeEach(async () => {
    echo = await startEchoServer();
    fixture = await startConnectionFixture({ scripts: true });
});

afterEach(async () => {
    await fixture.stop();
    await echo.close();
});

/** A connection to the echo server with one script for each event given. */
async function scripted(sources: Record<string, string>): Promise<void> {
    const scripts = Object.fromEntries(
        Object.entries(sources).map(([event, source]) => [event, { source }]),
    );

    await fixture.connection('echo', { url: echo.url, scripts });
}

const PASSING = {
    onBeforeConnect: 'mandor.test("before", () => {});',
    onConnect: 'mandor.test("connected", () => {}); mandor.socket.send("hello");',
    onMessage: 'mandor.test("heard " + mandor.message.text, () => {});',
};

describe('the verdict of a test of a connection', () => {
    it('gathers the tests of every script, with the one of the last frame', async () => {
        await scripted(PASSING);

        const report = await fixture.test({ id: 'chat/echo' });

        expect(report).toMatchObject({ passed: true, verified: true, failure: null });
        expect(report.tests).toEqual([
            { event: 'onBeforeConnect', name: 'before', passed: true },
            { event: 'onConnect', name: 'connected', passed: true },
            { event: 'onMessage', name: 'heard hello', passed: true },
        ]);
    });

    it('does not pass with a red test, and says which and why', async () => {
        await scripted({
            ...PASSING,
            onMessage:
                'mandor.test("greets", () => { throw new Error("got " + mandor.message.text); });',
        });

        const report = await fixture.test({ id: 'chat/echo', waitFor: { messages: 1 } });

        expect(report).toMatchObject({ passed: false, verified: true, failure: 'tests' });
        expect(report.tests.at(-1)).toMatchObject({
            event: 'onMessage',
            name: 'greets',
            passed: false,
            message: expect.stringContaining('got hello') as string,
        });
    });

    it('counts a red test among more than one note would hold', async () => {
        await scripted({
            onConnect: 'mandor.socket.send("a"); mandor.socket.send("b");',
            onMessage:
                'for (let i = 0; i < 150; i += 1) { mandor.test("t" + i, () => {}); }' +
                'mandor.test("last", () => { if (mandor.message.text === "b") { throw new Error("no"); } });',
        });

        const report = await fixture.test({ id: 'chat/echo', waitFor: { messages: 2 } });

        expect(report).toMatchObject({ passed: false, failure: 'tests' });
        expect(report.testsOmitted).toBeGreaterThan(0);
        expect(report.tests.filter((each) => !each.passed).map(({ name }) => name)).toEqual([
            'last',
        ]);
    });

    it('verifies nothing when no test ran', async () => {
        await scripted({ onConnect: 'mandor.socket.send("hello");' });

        const report = await fixture.test({ id: 'chat/echo' });

        expect(report).toMatchObject({ passed: true, verified: false, failure: null, tests: [] });
    });

    it('does not pass when a script ends in an error', async () => {
        await scripted({ ...PASSING, onMessage: 'throw new Error("broken handler");' });

        const report = await fixture.test({ id: 'chat/echo' });

        expect(report).toMatchObject({ passed: false, failure: 'error' });
        expect(JSON.stringify(report.scriptNotes)).toContain('broken handler');
    });

    it('does not pass when the connection did not open', async () => {
        await scripted({ onBeforeConnect: 'throw new Error("not today");' });

        const report = await fixture.test({ id: 'chat/echo' });

        expect(report).toMatchObject({
            opened: false,
            passed: false,
            verified: false,
            failure: 'error',
        });
    });

    it('does not pass when what it waited for never came', async () => {
        await scripted(PASSING);

        const report = await fixture.test({
            id: 'chat/echo',
            waitFor: { messages: 5 },
            timeoutMs: 2_000,
        });

        expect(report).toMatchObject({ ended: 'timeout', passed: false, failure: 'wait' });
    });

    it('passes when what it waited for came', async () => {
        await scripted(PASSING);

        const report = await fixture.test({ id: 'chat/echo', waitFor: { messages: 1 } });

        expect(report).toMatchObject({ ended: 'condition', passed: true, failure: null });
    });

    it('does not pass when nobody answers at the url', async () => {
        await fixture.connection('nobody', { url: 'ws://127.0.0.1:1' });

        const report = await fixture.test({ id: 'chat/nobody' });

        expect(report).toMatchObject({ opened: false, passed: false, failure: 'error' });
    });

    it('does not pass when a message did not leave', async () => {
        const server = await startGraphqlServer();

        await fixture.connection('gql', { transport: 'graphql', url: server.url });

        const broken = await fixture.saved('broken', 'operation', {
            graphql: { query: '{ hello }', variables: '{ nope' },
        });
        const report = await fixture.test({ id: 'chat/gql', send: [broken] });

        expect(report.sent[0]?.error).toEqual(expect.any(String));
        expect(report).toMatchObject({ opened: true, passed: false, failure: 'send' });
        await server.close();
    });

    it('does not pass when an ack never comes', async () => {
        const server = await startSocketIoServer();

        server.ignore('join');
        await fixture.connection('io', {
            transport: 'socketio',
            url: server.url,
            socketio: { ackTimeoutMs: 1_000 },
        });

        const join = await fixture.saved('join', 'socketio', {
            event: 'join',
            payload: '1',
            payloadType: 'json',
            schema: '',
            expectAck: { enabled: true, timeoutMs: 1_000 },
        });
        const report = await fixture.test({
            id: 'chat/io',
            send: [join],
            waitFor: { messages: 1 },
            // Nothing ever arrives, so the test lasts its whole time: past the ack's, not more.
            timeoutMs: 3_000,
        });

        expect(report).toMatchObject({ passed: false, failure: 'ack' });
        await server.close();
    });
});

describe('mandor tool test_connection', () => {
    /** Runs the tool over the echo connection until its first frame was judged. */
    function run() {
        const input = { id: 'chat/echo', waitFor: { messages: 1 } };
        const flags = ['--allow-execute', '--allow-scripts'];

        return runTool(fixture.cli.appData, ['test_connection', JSON.stringify(input), ...flags]);
    }

    it('exits 0 with a verdict that passed', async () => {
        await scripted(PASSING);

        const { code, err } = await run();

        expect(code, err).toBe(EXIT_CODE.passed);
    });

    it('exits 1 with a verdict that did not', async () => {
        await scripted({
            ...PASSING,
            onMessage: 'mandor.test("greets", () => { throw new Error("no"); });',
        });

        const { code, err, out } = await run();

        expect(code, err).toBe(EXIT_CODE.failed);
        expect(JSON.parse(out)).toMatchObject({ passed: false, failure: 'tests' });
    });
});
