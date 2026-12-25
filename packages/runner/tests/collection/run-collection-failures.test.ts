import { writeFile } from 'node:fs/promises';

import { workspaceFile } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { startRunFixture, type RunFixture } from './support/run-fixture.js';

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

function urls(): string[] {
    return fixture.server.received.map(({ url }) => url);
}

/** No server listens on port 1: the request never reaches one. */
const NOWHERE = 'http://127.0.0.1:1/';

describe('a run that stops early', () => {
    it('stops at the first request that does not pass when told to bail', async () => {
        await fixture.request('orders/create', { name: 'Create', url: NOWHERE });

        const run = await fixture.run({ path: 'orders', bail: true });

        expect(run).toMatchObject({ ok: true, value: { stopped: 'bail', passed: false } });
        expect(run.ok && run.value.steps).toHaveLength(1);
        expect(urls()).toEqual([]);
    });

    it('does not count as stopped a bail on its last request', async () => {
        await fixture.request('orders/list', { name: 'List', url: NOWHERE });

        const run = await fixture.run({ path: 'orders', bail: true });

        expect(run).toMatchObject({ ok: true, value: { stopped: null, passed: false } });
    });

    it('stops where it is cut, and the request in flight ends as cut', async () => {
        const cut = new AbortController();

        await fixture.request('orders/create', { name: 'Create', url: '{{baseUrl}}/slow' });
        fixture.onArrive((url) => {
            if (url === '/slow') {
                cut.abort();
            }
        });

        const run = await fixture.run({ path: 'orders' }, { signal: cut.signal });

        expect(run).toMatchObject({
            ok: true,
            value: {
                steps: [{ id: 'orders/create', error: { code: 'request-aborted' } }],
                stopped: 'cancelled',
                passed: false,
            },
        });
        expect(urls()).toEqual(['/slow']);
    });

    /** Nothing is left to skip, but the run was cut all the same and does not report as complete. */
    it('stops as cut when the cut comes during its last request', async () => {
        const cut = new AbortController();

        await fixture.request('orders/list', { name: 'List', url: '{{baseUrl}}/slow' });
        fixture.onArrive((url) => {
            if (url === '/slow') {
                cut.abort();
            }
        });

        const run = await fixture.run({ path: 'orders/list' }, { signal: cut.signal });

        expect(run).toMatchObject({
            ok: true,
            value: {
                steps: [{ id: 'orders/list', error: { code: 'request-aborted' } }],
                stopped: 'cancelled',
            },
        });
    });

    it('sends nothing when it is cut before it starts', async () => {
        const run = await fixture.run({ path: 'orders' }, { signal: AbortSignal.abort() });

        expect(run).toMatchObject({ ok: true, value: { steps: [], stopped: 'cancelled' } });
        expect(urls()).toEqual([]);
    });
});

describe('a run with files it cannot read', () => {
    beforeEach(async () => {
        await fixture.file('orders/broken.yaml', 'kind: request\nname: Broken\nbody: [\n');
    });

    /** A target whose every request is broken is no run of nothing: it fails for those files. */
    it('runs a collection that holds only broken requests, unless tags leave it none', async () => {
        await fixture.file('drafts/collection.yaml', 'name: Drafts\norder: [broken]\n');
        await fixture.file('drafts/broken.yaml', 'kind: request\nname: Broken\nbody: [\n');

        const run = await fixture.run({ path: 'drafts' });
        const tagged = await fixture.run({
            path: 'drafts',
            tags: { include: ['smoke'], exclude: [] },
        });

        expect(run).toMatchObject({
            ok: true,
            value: { steps: [], unreadable: [{ id: 'drafts/broken' }], passed: false },
        });
        expect(tagged).toMatchObject({ ok: false, error: { code: 'not-found' } });
    });

    it('names them by their place in the collection, never by the disk', async () => {
        const run = await fixture.run({ path: 'orders' });

        expect(run).toMatchObject({
            ok: true,
            value: {
                unreadable: [{ id: 'orders/broken' }],
                totals: { requests: 2 },
                passed: false,
            },
        });
        expect(JSON.stringify(run)).not.toContain(fixture.server.root);
    });

    it('leaves out those outside its target', async () => {
        const run = await fixture.run({ path: 'orders/list' });

        expect(run).toMatchObject({ ok: true, value: { unreadable: [], passed: true } });
    });

    it('takes one it is pointed at as its target', async () => {
        const run = await fixture.run({ path: 'orders/broken' });

        expect(run).toMatchObject({
            ok: true,
            value: { steps: [], unreadable: [{ id: 'orders/broken' }], passed: false },
        });
    });

    it('runs nothing when told to bail', async () => {
        const run = await fixture.run({ path: 'orders', bail: true });

        expect(run).toMatchObject({ ok: true, value: { steps: [], stopped: 'bail' } });
        expect(urls()).toEqual([]);
    });
});

/** The auth, the variables and the tests of a level are in its file: a run without them is no pass. */
describe('a run under a level whose file it cannot read', () => {
    beforeEach(async () => {
        await fixture.file('orders/refunds/folder.yaml', 'name: [\n');
        await fixture.request('orders/refunds/one', {
            name: 'One',
            url: '{{baseUrl}}/echo?step=one',
        });
    });

    it.each([false, true])(
        'sends the requests, names the level once and fails (scripts off: %s)',
        async (skipScripts) => {
            await fixture.request('orders/refunds/two', {
                name: 'Two',
                url: '{{baseUrl}}/echo?step=two',
            });

            const run = await fixture.run({ path: 'orders', skipScripts });

            expect(run).toMatchObject({
                ok: true,
                value: {
                    unreadable: [{ id: 'orders/refunds' }],
                    totals: { requests: 4, failed: 0 },
                    passed: false,
                },
            });
            expect(run.ok && run.value.unreadable).toHaveLength(1);
            expect(JSON.stringify(run)).not.toContain(fixture.server.root);
        },
    );

    it('runs nothing when told to bail', async () => {
        const run = await fixture.run({ path: 'orders', bail: true });

        expect(run).toMatchObject({ ok: true, value: { steps: [], stopped: 'bail' } });
        expect(urls()).toEqual([]);
    });

    it('leaves out a level nothing of the run hangs from', async () => {
        const run = await fixture.run({ path: 'orders/list' });

        expect(run).toMatchObject({ ok: true, value: { unreadable: [], passed: true } });
    });

    it('names a collection and a workspace whose files are broken', async () => {
        await fixture.file('orders/collection.yaml', 'name: [\n');
        await writeFile(workspaceFile(fixture.server.root, 'payments'), 'name: [\n');

        const run = await fixture.run({ path: 'orders/list' });

        expect(run).toMatchObject({
            ok: true,
            value: { unreadable: [{ id: 'orders' }, { id: 'workspace' }], passed: false },
        });
    });
});
