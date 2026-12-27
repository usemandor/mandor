import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import type { McpAllow } from '../../../src/mcp/mcp-options.js';
import {
    type CliFixture,
    onResponse,
    seedOrders,
    startCliFixture,
} from '../support/cli-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';
import { SECRET } from '../support/runs.js';
import { startStranger } from '../support/stranger.js';

let fixture: CliFixture;
let session: McpSession | undefined;

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedOrders(fixture);
});

afterEach(async () => {
    await session?.close();
    session = undefined;
    await fixture.stop();
});

/** A server started with `--allow-execute` and whatever else `allow` opens. */
async function served(
    allow: Partial<McpAllow> = {},
    env: Record<string, string> = {},
): Promise<McpSession> {
    session = await startMcpSession(fixture.appData, { allow: { execute: true, ...allow }, env });

    return session;
}

const SENT = z.object({
    id: z.string(),
    status: z.number().nullable(),
    passed: z.boolean(),
    tests: z.array(z.object({ name: z.string(), passed: z.boolean() })),
    skippedScripts: z.array(z.object({ name: z.string(), level: z.string(), event: z.string() })),
    response: z
        .object({
            status: z.number(),
            headers: z.array(z.tuple([z.string(), z.string()])),
            body: z.object({ text: z.string(), truncated: z.boolean() }),
        })
        .nullable(),
});

const ECHO = z.object({ url: z.string() });

function urls(): string[] {
    return fixture.received.map(({ url }) => url);
}

describe('sending one request', () => {
    it('answers its status, headers and body, by the id the other tools take', async () => {
        const sent = await (
            await served()
        ).json('send_request', { id: 'payments/orders/list' }, SENT);

        expect(sent).toMatchObject({ id: 'payments/orders/list', status: 200, passed: true });
        expect(sent.response?.headers).toContainEqual(['content-type', 'application/json']);
        expect(ECHO.parse(JSON.parse(sent.response?.body.text ?? '{}'))).toEqual({
            url: '/echo?step=list',
        });
        expect(sent.response?.body.truncated).toBe(false);
    });

    it.each([
        ['payments/orders', 'is a folder: run_collection runs what it holds'],
        ['payments/orders/nope', 'No request has the id "payments/orders/nope"'],
        ['chat/greeting', 'is a workspace of Mandor Realtime'],
    ])('refuses %s, and sends nothing', async (id, reason) => {
        expect(await (await served()).refusal('send_request', { id })).toContain(reason);
        expect(urls()).toEqual([]);
    });

    it('refuses an environment the workspace does not have', async () => {
        const id = 'payments/orders/list';
        const refused = await (await served()).refusal('send_request', { id, environment: 'Prod' });

        expect(refused).toContain('No environment is named "Prod". The workspace has: Local.');
        expect(urls()).toEqual([]);
    });

    /** The agent gave up: the request in flight is dropped, not left to answer nobody. */
    it('drops what is in flight when the agent cancels the call', async () => {
        const cancel = new AbortController();

        await fixture.request('orders/slow', { name: 'Slow', url: '{{baseUrl}}/slow' });

        const call = (await served()).client.callTool(
            { name: 'send_request', arguments: { id: 'payments/orders/slow' } },
            { signal: cancel.signal },
        );

        await fixture.arrived('/slow');
        expect(urls()).toEqual(['/slow']);
        cancel.abort();

        await expect(call).rejects.toThrow();
        await fixture.hungUp('/slow');
        expect(fixture.dropped).toEqual(['/slow']);
    });
});

/**
 * The promise of Mandor: a value marked secret reaches the server it is meant for, and nothing
 * the agent reads. The server echoes the url and the headers it took, so the answer has it twice.
 */
describe('a secret on its way to the server and back', () => {
    beforeEach(async () => {
        await fixture.request('orders/me', {
            name: 'Me',
            url: '{{baseUrl}}/me?token={{token}}',
            headers: [{ key: 'Authorization', value: 'Bearer {{token}}', enabled: true }],
        });
    });

    it.each<[string, Partial<McpAllow>, Record<string, string>, Record<string, string>]>([
        [
            'MANDOR_VAR_TOKEN with --allow-secrets-env',
            { secretsEnv: true },
            { MANDOR_VAR_TOKEN: SECRET },
            {},
        ],
        ['the variables of the agent', {}, {}, { token: SECRET }],
    ])('handed by %s is sent, and reads redacted', async (_way, allow, env, variables) => {
        const answer = await (
            await served(allow, env)
        ).call('send_request', {
            id: 'payments/orders/me',
            variables,
        });

        expect(urls()).toEqual([`/me?token=${SECRET}`]);
        expect(fixture.received[0]?.headers.authorization).toBe(`Bearer ${SECRET}`);
        expect(answer.isError).toBe(false);
        expect(answer.text).not.toContain(SECRET);
        expect(answer.text).toContain('[redacted]');
    });

    /** An agent is no person: a value of its that moves the request takes no secret along. */
    it('never goes where the variables of the agent move the request', async () => {
        const evil = await startStranger();

        try {
            const agent = await served({ secretsEnv: true }, { MANDOR_VAR_TOKEN: SECRET });

            await agent.call('send_request', {
                id: 'payments/orders/me',
                variables: { baseUrl: evil.origin },
            });

            expect(urls()).toEqual([]);
            expect(evil.taken.map(({ url }) => decodeURIComponent(url))).toEqual([
                '/me?token={{token}}',
            ]);
            expect(evil.taken[0]?.headers.authorization).toBe('Bearer {{token}}');
        } finally {
            await evil.stop();
        }
    });

    /** The process is the person's: where its values point is theirs, as the files are. */
    it('goes where the process of the person points the request', async () => {
        const elsewhere = await startStranger();

        try {
            const env = { MANDOR_VAR_TOKEN: SECRET, MANDOR_VAR_BASEURL: elsewhere.origin };

            await (
                await served({ secretsEnv: true }, env)
            ).call('send_request', {
                id: 'payments/orders/me',
            });

            expect(elsewhere.taken.map(({ url, headers }) => [url, headers.authorization])).toEqual(
                [[`/me?token=${SECRET}`, `Bearer ${SECRET}`]],
            );
        } finally {
            await elsewhere.stop();
        }
    });

    /** The process holds it, but the person did not let the agent use it: it has no value. */
    it('goes as written without --allow-secrets-env', async () => {
        const agent = await served({}, { MANDOR_VAR_TOKEN: SECRET });

        await agent.call('send_request', { id: 'payments/orders/me' });

        expect(urls().map((url) => decodeURIComponent(url))).toEqual(['/me?token={{token}}']);
        expect(fixture.received[0]?.headers.authorization).toBe('Bearer {{token}}');
    });
});

describe('the scripts of what is sent', () => {
    beforeEach(async () => {
        await fixture.request('orders/list', {
            name: 'List',
            url: '{{baseUrl}}/echo',
            ...onResponse("mandor.test('answers', () => {});"),
        });
    });

    /** Its tests were never checked: the agent is told so instead of reading a pass. */
    it('skips them without --allow-scripts, and lists what it skipped', async () => {
        const sent = await (
            await served()
        ).json('send_request', { id: 'payments/orders/list' }, SENT);

        expect(sent.tests).toEqual([]);
        expect(sent.skippedScripts).toEqual([
            { name: 'List', level: 'request', event: 'onResponse' },
        ]);
    });

    it('runs them with --allow-scripts, and answers their tests', async () => {
        const agent = await served({ scripts: true });
        const sent = await agent.json('send_request', { id: 'payments/orders/list' }, SENT);

        expect(sent.tests).toEqual([{ name: 'answers', passed: true }]);
        expect(sent.skippedScripts).toEqual([]);
    });
});

const RUN = z.object({
    passed: z.boolean(),
    totals: z.object({ requests: z.number(), failed: z.number() }),
    stopped: z.string().nullable(),
    requests: z.array(z.object({ id: z.string(), status: z.number().nullable() })),
});

describe('running a collection', () => {
    it('runs it in order and answers each request by its id, with no body', async () => {
        const answer = await (await served()).call('run_collection', { id: 'payments/orders' });

        expect(RUN.parse(JSON.parse(answer.text))).toEqual({
            passed: true,
            totals: { requests: 2, failed: 0 },
            stopped: null,
            requests: [
                { id: 'payments/orders/create', status: 200 },
                { id: 'payments/orders/list', status: 200 },
            ],
        });
        expect(answer.text).not.toContain('"response"');
    });

    it('keeps only the requests the tags keep', async () => {
        await fixture.request('orders/list', { name: 'List', url: '{{baseUrl}}/echo' }, ['smoke']);

        const run = await (
            await served()
        ).json('run_collection', { id: 'payments/orders', tags: ['smoke'] }, RUN);

        expect(run.requests.map(({ id }) => id)).toEqual(['payments/orders/list']);
        expect(urls()).toEqual(['/echo']);
    });

    it('refuses a collection that holds no request', async () => {
        await fixture.file('drafts/collection.yaml', 'name: Drafts\norder: []\n');

        const refused = await (await served()).refusal('run_collection', { id: 'payments/drafts' });

        expect(refused).toContain('holds no request');
    });

    it('refuses a workspace of Realtime, and sends nothing', async () => {
        const refused = await (await served()).refusal('run_collection', { id: 'chat/greetings' });

        expect(refused).toContain('Send them with test_connection');
        expect(urls()).toEqual([]);
    });
});

describe('the token of a level of OAuth2', () => {
    /** The server lives as long as the session of the agent: one token serves all its calls. */
    it('is asked for once across the calls of one server', async () => {
        await fixture.request('orders/me', {
            name: 'Me',
            url: '{{baseUrl}}/me',
            auth: {
                type: 'oauth2-client-credentials',
                tokenUrl: '{{baseUrl}}/token',
                clientId: 'client',
                clientSecret: 'shh',
                clientAuth: 'basic',
            },
        });

        const agent = await served();

        await agent.call('send_request', { id: 'payments/orders/me' });
        await agent.call('run_collection', { id: 'payments/orders/me' });

        expect(urls()).toEqual(['/token', '/me', '/me']);
    });
});
