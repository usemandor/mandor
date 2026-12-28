import type { IncomingMessage, ServerResponse } from 'node:http';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { READ_BACK_BYTES } from '../../src/request/stored-text.js';
import { SPILL_BYTES } from '../../src/request/body-limits.js';

import { startRunFixture, type RunFixture } from './support/run-fixture.js';

/** A 200 that says in `errors` its operation failed, padded in `data` to weigh `bytes` or more. */
function failedAnswerOf(bytes: number): string {
    return JSON.stringify({
        data: { pad: 'x'.repeat(bytes) },
        errors: [{ message: 'no such hero' }],
    });
}

/** What each url answers: a body past the limit of reading, and one that is stored but read. */
const BODIES: Record<string, string> = {
    '/too-large': failedAnswerOf(READ_BACK_BYTES),
    '/stored': failedAnswerOf(2 * SPILL_BYTES),
};

function answerOfBodies(request: IncomingMessage, response: ServerResponse): boolean {
    const body = BODIES[request.url ?? ''];

    if (body === undefined) {
        return false;
    }

    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(body);

    return true;
}

const QUERY = { query: 'query Hero { hero { name } }', variables: '' };

const TEST_THAT_PASSES = {
    scripts: { onResponse: { source: "mandor.test('answers', () => {});" } },
};

let fixture: RunFixture;

beforeEach(async () => {
    fixture = await startRunFixture({ route: answerOfBodies });
});

afterEach(async () => {
    await fixture.stop();
});

describe('a GraphQL answer too large to be read for its errors', () => {
    beforeEach(async () => {
        await fixture.graphql('checks/hero', { url: '{{baseUrl}}/too-large', graphql: QUERY });
    });

    it('passes a run that is not strict, not verified', async () => {
        const run = await fixture.run({ path: 'checks/hero' });

        expect(run).toMatchObject({
            ok: true,
            value: {
                steps: [{ status: 200, verified: false, failure: null, passed: true }],
                totals: { failed: 0, unverified: 1 },
                passed: true,
            },
        });
    });

    it('fails a strict run, which no test checked, as unread', async () => {
        const run = await fixture.run({ path: 'checks/hero', strict: true });

        expect(run).toMatchObject({
            ok: true,
            value: {
                steps: [{ status: 200, verified: false, failure: 'graphql-unread', passed: false }],
                totals: { failed: 1, unverified: 1 },
                passed: false,
            },
        });
    });

    it('hands the answer to whoever listens marked as not checked, with no errors read', async () => {
        await fixture.run({ path: 'checks/hero' });

        const finished = fixture.events.find((event) => event.kind === 'finished');

        expect(finished).toMatchObject({ response: { status: 200, graphqlUninspected: true } });
        expect(finished?.kind === 'finished' && finished.response?.graphqlErrors).toBeUndefined();
    });

    it('passes a strict run once a test checked it', async () => {
        await fixture.graphql('checks/hero', {
            url: '{{baseUrl}}/too-large',
            graphql: QUERY,
            ...TEST_THAT_PASSES,
        });

        const run = await fixture.run({ path: 'checks/hero', strict: true });

        expect(run).toMatchObject({
            ok: true,
            value: {
                steps: [{ verified: true, failure: null, passed: true }],
                totals: { failed: 0, unverified: 0 },
                passed: true,
            },
        });
    });

    it('is no concern of a request of HTTP, whose answer says nothing of GraphQL', async () => {
        await fixture.request('checks/plain', { url: '{{baseUrl}}/too-large' });

        const run = await fixture.run({ path: 'checks/plain', strict: true });

        expect(run).toMatchObject({
            ok: true,
            value: { steps: [{ status: 200, failure: null, passed: true }], passed: true },
        });
    });
});

describe('a GraphQL answer that came to disk but is not too large to be read', () => {
    it('fails a strict run for its errors, as an answer in memory does', async () => {
        await fixture.graphql('checks/hero', { url: '{{baseUrl}}/stored', graphql: QUERY });

        const lenient = await fixture.run({ path: 'checks/hero' });
        const strict = await fixture.run({ path: 'checks/hero', strict: true });

        expect(lenient).toMatchObject({
            ok: true,
            value: { steps: [{ failure: null, passed: true }] },
        });
        expect(strict).toMatchObject({
            ok: true,
            value: { steps: [{ failure: 'graphql-errors', passed: false }], passed: false },
        });
    });
});
