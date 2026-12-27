// A url whose host no variable filled is not sent, by any tool that sends nor by `mandor run`.
import { createEnvironment } from '@mandor/schema';
import { writeDefaultEnvironment, writeEnvironment } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { runMandor } from '../../../src/cli/run-mandor.js';
import { type CliFixture, seedOrders, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { startConnectionFixture } from '../support/connection-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';
import { testIo } from '../support/test-io.js';

const FAILED = z.object({ passed: z.boolean(), error: z.object({ message: z.string() }) });

const RUN = z.object({ passed: z.boolean(), requests: z.array(FAILED) });

let fixture: CliFixture;
let session: McpSession;

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedOrders(fixture);
    session = await startMcpSession(fixture.appData, { allow: { execute: true } });
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

function send(args: Record<string, unknown> = {}) {
    return session.json('send_request', { id: 'payments/orders/list', ...args }, FAILED);
}

describe('a url whose host still holds a variable', () => {
    it('is not sent: the answer names it and the environment that gives it no value', async () => {
        await fixture.request('orders/list', { name: 'List', url: 'https://{{authUrl}}/token' });

        const sent = await send();

        expect(sent.passed).toBe(false);
        expect(sent.error.message).toContain('{{authUrl}} in the host of the url has no value');
        expect(sent.error.message).toContain('The environment "Local" gives none');
    });

    it('names the environments to choose when none is, and picks none of them', async () => {
        await writeDefaultEnvironment(fixture.root, WORKSPACE, null);

        const one = await send();

        await writeEnvironment(
            fixture.root,
            WORKSPACE,
            createEnvironment({ id: 'staging', name: 'Staging', variables: [] }),
        );
        const two = await send();

        expect(one.error.message).toContain('the workspace has one, "Local", and no default');
        expect(two.error.message).toContain('pass "environment" with one of: "Local", "Staging"');
        expect(fixture.received).toEqual([]);
    });

    it('fails each request of a run, and sends none', async () => {
        await writeDefaultEnvironment(fixture.root, WORKSPACE, null);

        const run = await session.json('run_collection', { id: 'payments/orders' }, RUN);

        expect(run.passed).toBe(false);
        expect(run.requests.map(({ error }) => error.message)).toEqual([
            expect.stringContaining('{{baseUrl}}'),
            expect.stringContaining('{{baseUrl}}'),
        ]);
        expect(fixture.received).toEqual([]);
    });

    it('is sent once a variable handed to the run fills the host', async () => {
        await writeDefaultEnvironment(fixture.root, WORKSPACE, null);

        const run = await session.call('send_request', {
            id: 'payments/orders/list',
            variables: { baseUrl: fixture.origin },
        });

        expect(JSON.parse(run.text)).toMatchObject({ passed: true });
        expect(fixture.received).toHaveLength(1);
    });

    it('leaves a variable outside the host as written, and sends', async () => {
        await fixture.request('orders/list', { name: 'List', url: '{{baseUrl}}/a/{{nothing}}' });

        const sent = await session.call('send_request', { id: 'payments/orders/list' });

        expect(JSON.parse(sent.text)).toMatchObject({ passed: true });
        expect(fixture.received).toHaveLength(1);
    });

    it('is not sent by mandor run either, which tells to pass --env', async () => {
        await writeDefaultEnvironment(fixture.root, WORKSPACE, null);

        const { io, out } = testIo(['run', 'Payments/Orders'], { appData: fixture.appData });

        await expect(runMandor(io)).resolves.toBe(1);
        expect(out.text()).toContain('{{baseUrl}} in the host of the url has no value');
        expect(out.text()).toContain('pass --env');
        expect(fixture.received).toEqual([]);
    });
});

describe('a connection whose host still holds a variable', () => {
    it('is not dialed: the report names it', async () => {
        const chat = await startConnectionFixture();

        try {
            await chat.connection('echo', { url: 'ws://{{wsHost}}/chat' });

            const report = await chat.test({ id: 'chat/echo' });

            expect(report.opened).toBe(false);
            expect(report.error?.message).toContain('{{wsHost}} in the host of the url');
            expect(report.error?.message).toContain('The workspace has no environments');
        } finally {
            await chat.stop();
        }
    });
});
