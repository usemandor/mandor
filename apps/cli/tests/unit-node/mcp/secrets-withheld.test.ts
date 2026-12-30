// A send whose destination moved goes out with no secret: what answers says which names stayed
// (`withheld-view.ts`, `run/secrets-hint.ts`).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { runMandor } from '../../../src/cli/run-mandor.js';
import { type CliFixture, seedOrders, startCliFixture } from '../support/cli-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';
import { startStranger, type Stranger } from '../support/stranger.js';
import { testIo } from '../support/test-io.js';

const NAMES = z.array(z.string()).optional();

const SENT = z.object({ secretsWithheld: NAMES, secretsHint: z.string().optional() });

const RUN = SENT.extend({ requests: z.array(z.object({ secretsWithheld: NAMES })) });

const BEARER = { type: 'bearer', token: '{{token}}' } as const;

const HEADER = { enabled: true, key: 'authorization', value: 'Bearer {{token}}' };

/** The secret has a value: one that had none would not be withheld, only missing. */
const ENV = { MANDOR_VAR_TOKEN: 'withheld-token-value' };

let fixture: CliFixture;
let session: McpSession;
let stranger: Stranger;

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedOrders(fixture);
    await fixture.request('orders/create', {
        name: 'Create',
        url: '{{baseUrl}}/create',
        headers: [HEADER],
    });
    await fixture.request('orders/list', { name: 'List', url: '{{baseUrl}}/list', auth: BEARER });
    session = await startMcpSession(fixture.appData, {
        allow: { execute: true, scripts: true, secretsEnv: true },
        env: ENV,
    });
    stranger = await startStranger();
});

afterEach(async () => {
    await session.close();
    await stranger.stop();
    await fixture.stop();
});

function send(id: string, args: Record<string, unknown> = {}) {
    return session.json('send_request', { id: `payments/orders/${id}`, ...args }, SENT);
}

function moved() {
    return { variables: { baseUrl: stranger.origin } };
}

describe('send_request to a destination the values of the call move', () => {
    it('names the secret a header lost, and how to send it', async () => {
        const answer = await send('create', moved());

        expect(answer.secretsWithheld).toEqual(['token']);
        expect(answer.secretsHint).toBe(
            'Held back `token`: `variables` moved the address. For another address, write an ' +
                'environment with it and pass it as "environment".',
        );
        expect(stranger.taken[0]?.headers.authorization).toBe('Bearer {{token}}');
    });

    it('names the secret the auth of the request lost', async () => {
        const answer = await send('list', moved());

        expect(answer.secretsWithheld).toEqual(['token']);
        expect(stranger.taken[0]?.headers.authorization).toBe('Bearer {{token}}');
    });

    it('says nothing when the destination did not move', async () => {
        const answer = await send('create');

        expect(answer).toEqual({});
    });

    it('answers the names alone, never the causes behind them', async () => {
        const answer = await session.json(
            'send_request',
            { id: 'payments/orders/create', ...moved() },
            z.looseObject({}),
        );

        expect(Object.keys(answer)).not.toContain('withheldCauses');
    });
});

describe('a secret this server has no value for', () => {
    it('is named with its variable, and with what the server lacks to read it', async () => {
        await session.close();
        session = await startMcpSession(fixture.appData, { allow: { execute: true }, env: ENV });

        const answer = await send('create');

        expect(answer.secretsWithheld).toEqual(['token']);
        expect(answer.secretsHint).toBe(
            '`token` has no value here: set MANDOR_VAR_TOKEN and start the server with ' +
                '--allow-secrets-env.',
        );
    });
});

describe('run_collection to a destination the values of the call move', () => {
    function run() {
        return session.json('run_collection', { id: 'payments/orders', ...moved() }, RUN);
    }

    it('names the secrets once when every request lost the same ones', async () => {
        const answer = await run();

        expect(answer.secretsWithheld).toEqual(['token']);
        expect(answer.secretsHint).toContain('`variables` moved the address');
        expect(answer.requests).toEqual([{}, {}]);
    });

    it('names them on each request when they differ', async () => {
        // A write keeps the keys it does not name, so the auth is taken away by saying none.
        const bare = { name: 'List', url: '{{baseUrl}}/list', auth: { type: 'none' } } as const;

        await fixture.request('orders/list', bare);

        const answer = await run();

        expect(answer.secretsWithheld).toBeUndefined();
        expect(answer.secretsHint).toContain('`token`: `variables` moved the address');
        expect(answer.requests).toEqual([{ secretsWithheld: ['token'] }, {}]);
    });
});

describe('mandor run of a request a script points elsewhere', () => {
    beforeEach(async () => {
        const source = `mandor.variables.set('baseUrl', '${stranger.origin}');`;

        await fixture.request('orders/create', {
            name: 'Create',
            url: '{{baseUrl}}/create',
            headers: [HEADER],
            scripts: { onBeforeRequest: { source } },
        });
    });

    async function run(...flags: string[]): Promise<string> {
        const argv = ['run', 'Payments/Orders/Create', ...flags];
        const { io, out } = testIo(argv, { appData: fixture.appData, env: ENV });

        await runMandor(io);

        return out.text();
    }

    it('tells under the request which secrets stayed, and the way out at the end', async () => {
        const text = await run();

        expect(text).toContain('secrets withheld: token');
        expect(text).toContain('Held back `token`: a script moved the address.');
        expect(text).toContain('write an environment with it and pass --env.');
    });

    it('names them in the report', async () => {
        const report = JSON.parse(await run('--json')) as unknown;

        expect(report).toMatchObject({ steps: [{ secretsWithheld: ['token'] }] });
    });
});
