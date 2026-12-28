import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { writeItem } from '@mandor/store-fs';

import type { CollectionRunEvent } from '../../src/collection/collection-run.js';
import { approvedScripts } from '../request/support/approved-scripts.js';
import { SECRET } from '../request/support/send-fixture.js';
import { startRunFixture, WORKSPACE, type RunFixture } from './support/run-fixture.js';

/** Approvals that let no script run, as a run the person did not open to scripts. */
const NOBODY = { isApproved: () => Promise.resolve(false) };

let fixture: RunFixture;

beforeEach(async () => {
    fixture = await startRunFixture();
    await fixture.file('orders/collection.yaml', 'name: Orders\norder: [create, list]\n');
    await fixture.request('orders/create', { name: 'Create', url: '{{baseUrl}}/echo?step=create' });
    await fixture.request('orders/list', { name: 'List', url: '{{baseUrl}}/echo?step=list' });
});

afterEach(async () => {
    await fixture.stop();
});

function onResponse(source: string) {
    return { scripts: { onResponse: { source } } };
}

function urls(): string[] {
    return fixture.server.received.map(({ url }) => url);
}

/** No server listens on port 1: the request never reaches one. */
const NOWHERE = 'http://127.0.0.1:1/';

/**
 * What `runRequest` tells of one request of a run: read from its file, sent, its scripts awaited,
 * and why it did not pass. It runs inside a whole run, as it always does.
 */
describe('a request of a run that does not pass', () => {
    it('fails on a test that fails, and the run with it', async () => {
        await fixture.request('orders/create', {
            name: 'Create',
            url: '{{baseUrl}}/echo',
            ...onResponse("mandor.test('is 201', () => { throw new Error('got 200'); });"),
        });

        const run = await fixture.run({ path: 'orders' });

        expect(run).toMatchObject({
            ok: true,
            value: {
                steps: [
                    {
                        status: 200,
                        tests: [{ name: 'is 201', passed: false, message: 'Error: got 200' }],
                        error: null,
                        passed: false,
                    },
                    { passed: true },
                ],
                totals: { requests: 2, failed: 1, tests: 1, testsFailed: 1 },
                stopped: null,
                passed: false,
            },
        });
    });

    it('names the network that did not answer, with no status', async () => {
        await fixture.request('orders/create', { name: 'Create', url: NOWHERE });

        const run = await fixture.run({ path: 'orders/create' });

        expect(run).toMatchObject({
            ok: true,
            value: {
                steps: [{ status: null, error: { code: 'request-unreachable' }, passed: false }],
            },
        });
    });

    it('fails on a script of its answer that ends in an error', async () => {
        await fixture.request('orders/create', {
            name: 'Create',
            url: '{{baseUrl}}/echo',
            ...onResponse("throw new Error('boom');"),
        });

        const run = await fixture.run({ path: 'orders/create' });
        const step = run.ok ? run.value.steps[0] : undefined;

        expect(step).toMatchObject({
            status: 200,
            error: { code: 'script-failed' },
            passed: false,
        });
        expect(step?.error?.message).toContain('boom');
    });

    it('fails a request whose body is not a request, and sends it not', async () => {
        await writeItem(fixture.server.root, WORKSPACE, 'orders/create', {
            kind: 'request',
            name: 'Create',
            tags: [],
            body: { method: 42 },
        });

        const run = await fixture.run({ path: 'orders' });

        expect(run).toMatchObject({
            ok: true,
            value: { steps: [{ status: null, error: { code: 'bad-request' } }, { passed: true }] },
        });
        expect(urls()).toEqual(['/echo?step=list']);
    });

    /** Nobody sits at a browser during a run: the sign-in fails at once, and says why. */
    it('fails as interactive a request that needs a person to sign in', async () => {
        await fixture.request('orders/create', {
            name: 'Create',
            url: '{{baseUrl}}/echo',
            auth: {
                type: 'oauth2-code-pkce',
                authorizationUrl: `${fixture.server.origin}/authorize`,
                tokenUrl: `${fixture.server.origin}/token`,
                clientId: 'client',
            },
        });

        const run = await fixture.run({ path: 'orders/create' });

        expect(run).toMatchObject({
            ok: true,
            value: { steps: [{ error: { code: 'auth-interactive' }, passed: false }] },
        });
        expect(urls()).toEqual([]);
    });
});

/** The last event of a run, which tells the one request it sent. */
function finished(): Extract<CollectionRunEvent, { kind: 'finished' }> | undefined {
    const last = fixture.events.at(-1);

    return last?.kind === 'finished' ? last : undefined;
}

describe('what comes back beside the step of a request', () => {
    /** The step says how it went; whoever reads an answer, as an agent does, gets it whole. */
    it('hands the answer as the transport gave it', async () => {
        await fixture.run({ path: 'orders/list' });

        expect(finished()?.response).toMatchObject({
            status: 200,
            body: { kind: 'inline', encoding: 'utf8' },
        });
        expect(finished()?.skippedScripts).toEqual([]);
    });

    it('hands no answer when nothing answered', async () => {
        await fixture.request('orders/list', { name: 'List', url: NOWHERE });
        await fixture.run({ path: 'orders/list' });

        expect(finished()?.response).toBeNull();
    });

    /** The step failed, and what did arrive is still there to read, secrets hidden as ever. */
    it('hands what arrived of an answer that was cut', async () => {
        await fixture.request('orders/list', {
            name: 'List',
            url: '{{baseUrl}}/partial?t={{token}}',
        });

        const run = await fixture.run({ path: 'orders/list' });

        expect(run).toMatchObject({
            ok: true,
            value: { steps: [{ error: { code: 'request-closed' }, passed: false }] },
        });
        expect(finished()?.response).toMatchObject({ status: 200, incomplete: true });
        expect(JSON.stringify(finished()?.response)).not.toContain(SECRET);
    });

    /** Not approved, a script does not run and is told: its tests were never checked. */
    it('tells the scripts it did not let run, and runs none of them', async () => {
        await fixture.request('orders/list', {
            name: 'List',
            url: '{{baseUrl}}/echo',
            ...onResponse("mandor.test('ok', () => {});"),
        });

        const deps = { scripts: { ...approvedScripts().scripts, approvals: NOBODY } };
        const run = await fixture.run({ path: 'orders/list' }, { deps });

        expect(run.ok && run.value.steps[0]?.tests).toEqual([]);
        expect(finished()?.skippedScripts).toEqual([
            expect.objectContaining({ name: 'List', level: 'request', event: 'onResponse' }),
        ]);
    });
});
