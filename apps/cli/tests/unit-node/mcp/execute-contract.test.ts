import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import type { RequestItem } from '@mandor/schema';

import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';
import { SECRET } from '../support/runs.js';

let fixture: CliFixture;
let session: McpSession;

/** An example of the 200 the server answers, with `schema` as what it promises. */
function documented(schema: object, fields: Partial<RequestItem> = {}): Partial<RequestItem> {
    const example = { name: 'OK', status: '200', contentType: 'application/json', body: '' };

    return {
        url: '{{baseUrl}}/echo',
        examples: [{ ...example, schema: JSON.stringify(schema) }],
        ...fields,
    };
}

beforeEach(async () => {
    fixture = await startCliFixture();
    await fixture.file('orders/collection.yaml', 'name: Orders\norder: [kept, broken]\n');
    await fixture.request('orders/kept', documented({ required: ['url'] }));
    await fixture.request('orders/broken', documented({ required: ['total'] }));
    session = await startMcpSession(fixture.appData, {
        allow: { execute: true, secretsEnv: true },
        env: { MANDOR_VAR_TOKEN: SECRET },
    });
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

const CONTRACT = z.object({
    result: z.string(),
    differences: z
        .array(z.object({ field: z.string(), expected: z.string(), got: z.string() }))
        .optional(),
});

const SENT = z.object({ passed: z.boolean(), contract: CONTRACT });

const RUN = z.object({
    passed: z.boolean(),
    totals: z.object({ failed: z.number(), differs: z.number() }),
    requests: z.array(z.object({ failure: z.string().nullable(), contract: CONTRACT })),
});

describe('what a sent request documents', () => {
    it('is told of the answer of one request, without failing it', async () => {
        const sent = await session.json('send_request', { id: 'payments/orders/broken' }, SENT);

        expect(sent).toEqual({
            passed: true,
            contract: {
                result: 'differs',
                differences: [
                    {
                        field: '/total',
                        expected: "must have required property 'total'",
                        got: 'missing',
                    },
                ],
            },
        });
    });

    it('is counted by a run, which strict fails for it', async () => {
        const lax = await session.json('run_collection', { id: 'payments/orders' }, RUN);
        const strict = await session.json(
            'run_collection',
            { id: 'payments/orders', strict: true },
            RUN,
        );

        expect(lax).toMatchObject({ passed: true, totals: { failed: 0, differs: 1 } });
        expect(strict).toMatchObject({ passed: false, totals: { failed: 1, differs: 1 } });
        expect(strict.requests.map(({ failure }) => failure)).toEqual([null, 'contract']);
    });

    /** The value that came may be the secret the request sent: it reads hidden, as the body does. */
    it('hides a secret the server repeats in the value that came', async () => {
        const schema = {
            properties: { headers: { properties: { 'x-key': { type: 'integer' } } } },
        };
        const headers = [{ key: 'x-key', value: '{{token}}', enabled: true }];

        await fixture.request('orders/broken', documented(schema, { headers }));

        const answer = await session.call('send_request', { id: 'payments/orders/broken' });

        expect(answer.text).toContain('/headers/x-key');
        expect(answer.text).toContain('[redacted]');
        expect(answer.text).not.toContain(SECRET);
    });

    it('answers what arrived of a response that was cut, and keeps it, judged by nothing', async () => {
        await fixture.request(
            'orders/broken',
            documented({ type: 'object' }, { url: '{{baseUrl}}/cut' }),
        );

        const answer = await session.call('send_request', {
            id: 'payments/orders/broken',
            saveExample: { name: 'Cut' },
        });

        expect(JSON.parse(answer.text)).toMatchObject({
            passed: false,
            error: { code: 'request-closed' },
            response: { status: 200, incomplete: true, body: { text: '{"half":' } },
            savedExample: { saved: true },
        });
        expect(answer.text).not.toContain('"contract"');
    });
});
