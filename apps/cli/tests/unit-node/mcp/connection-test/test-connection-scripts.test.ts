// The scripts and the environment of a tested connection: `connection-target.ts`,
// `socket-opening.ts` and `frame-view.ts` under `--allow-scripts` and without it.
import { writeEnvironment } from '@mandor/store-fs';
import { createEnvironment } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { startEchoServer } from '../../../../../../packages/transport-async/tests/support/echo-server.js';
import {
    type ConnectionFixture,
    startConnectionFixture,
} from '../../support/connection-fixture.js';

let fixture: ConnectionFixture;
let echo: Awaited<ReturnType<typeof startEchoServer>>;

const SCRIPTS = {
    onBeforeConnect: { source: 'mandor.request.headers.set("x-run", "1");' },
    onConnect: { source: 'mandor.socket.send("hello");' },
    onMessage: {
        source: 'if (mandor.message.text === "hello") { mandor.socket.send("world"); }',
    },
};

async function started(scripts: boolean): Promise<void> {
    fixture = await startConnectionFixture({ scripts });
    await fixture.connection('echo', { url: echo.url, scripts: SCRIPTS });
}

beforeEach(async () => {
    echo = await startEchoServer();
});

afterEach(async () => {
    await fixture.stop();
    await echo.close();
});

describe('a test of a connection with scripts', () => {
    it('runs them as the app does when they were allowed', async () => {
        await started(true);

        const report = await fixture.test({ id: 'chat/echo', waitFor: { messages: 2 } });

        expect(echo.lastHeaders()['x-run']).toBe('1');
        expect(echo.received()).toEqual(['hello', 'world']);
        expect(report.ended).toBe('condition');
        expect(report.scriptNotes?.map(({ event }) => event)).toContain('onBeforeConnect');
        expect(report.skippedScripts).toBeUndefined();
    });

    it('runs none without it, and names what it left out', async () => {
        await started(false);

        const report = await fixture.test({ id: 'chat/echo' });

        expect(report.skippedScripts).toEqual(['onBeforeConnect', 'onConnect', 'onMessage']);
        expect(echo.lastHeaders()['x-run']).toBeUndefined();
        expect(echo.received()).toEqual([]);
    });

    it('dials nothing when the script before the connection breaks', async () => {
        await started(true);
        await fixture.connection('broken', {
            url: echo.url,
            scripts: { onBeforeConnect: { source: 'throw new Error("not today");' } },
        });

        const report = await fixture.test({ id: 'chat/broken' });

        expect(report).toMatchObject({ opened: false, error: { reason: 'script' } });
        expect(report.error?.message).toContain('not today');
        expect(echo.accepted()).toBe(0);
    });
});

describe('the environment of a test of a connection', () => {
    it('is the one written, else the one of the connection, else the default', async () => {
        fixture = await startConnectionFixture();
        const variable = (value: string) => [{ name: 'room', value, enabled: true, secret: false }];

        await fixture.environment(variable('default'));

        for (const id of ['own', 'asked']) {
            await writeEnvironment(
                fixture.cli.realtimeRoot,
                'chat',
                createEnvironment({ id, name: id, variables: variable(id) }),
            );
        }

        await fixture.connection('plain', { url: `${echo.url}/{{room}}` });
        await fixture.connection('tied', { url: `${echo.url}/{{room}}`, environmentId: 'own' });

        const urls = [
            await fixture.test({ id: 'chat/plain' }),
            await fixture.test({ id: 'chat/tied' }),
            await fixture.test({ id: 'chat/tied', environment: 'asked' }),
            await fixture.test({ id: 'chat/tied', variables: { room: 'call' } }),
        ].map(({ url }) => url?.slice(echo.url.length));

        expect(urls).toEqual(['/default', '/own', '/asked', '/call']);
        await expect(
            fixture.session.refusal('test_connection', { id: 'chat/plain', environment: 'no' }),
        ).resolves.toContain('No environment is named "no"');
    });
});

/** With nothing to send, a test that judges what arrives listens until the server goes quiet. */
describe('a test that sends nothing to a connection that judges what arrives', () => {
    async function judged(scripts: Record<string, { source: string }>) {
        fixture = await startConnectionFixture({ scripts: true });
        await fixture.connection('judged', { url: echo.url, scripts });

        return fixture.test({ id: 'chat/judged' });
    }

    it('ends once the server has said nothing for a while, not at its time limit', async () => {
        const report = await judged({
            onMessage: { source: 'mandor.test("heard", () => {});' },
        });

        expect(report.ended).toBe('settled');
        expect(report.tests).toEqual([]);
    });

    it('hears every message the server has to say, one after another', async () => {
        const report = await judged({
            onConnect: { source: 'mandor.socket.send("a");' },
            onMessage: {
                source: [
                    'mandor.test(mandor.message.text, () => {});',
                    'if (mandor.message.text === "a") { mandor.socket.send("b"); }',
                ].join(' '),
            },
        });

        expect(report.ended).toBe('settled');
        expect(report.tests.map(({ name }) => name)).toEqual(['a', 'b']);
    });
});
