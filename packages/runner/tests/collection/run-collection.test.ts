import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { writeItem } from '@mandor/store-fs';

import { startRunFixture, WORKSPACE, type RunFixture } from './support/run-fixture.js';

let fixture: RunFixture;

beforeEach(async () => {
    fixture = await startRunFixture();
    await fixture.file('orders/collection.yaml', 'name: Orders\norder: [create, admin, list]\n');
    await fixture.file('orders/admin/folder.yaml', 'name: Admin\norder: [purge]\n');
    await fixture.request('orders/create', {
        name: 'Create',
        method: 'POST',
        url: '{{baseUrl}}/echo?step=create',
    });
    await fixture.request('orders/admin/purge', {
        name: 'Purge',
        url: '{{baseUrl}}/echo?step=purge',
    });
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

describe('running a collection', () => {
    it('sends its requests in the order it keeps, folders included', async () => {
        const run = await fixture.run({ path: 'orders' });

        expect(urls()).toEqual(['/echo?step=create', '/echo?step=purge', '/echo?step=list']);
        expect(run).toMatchObject({
            ok: true,
            value: {
                steps: [
                    {
                        id: 'orders/create',
                        name: 'Create',
                        trail: ['Orders', 'Create'],
                        method: 'POST',
                    },
                    { id: 'orders/admin/purge', trail: ['Orders', 'Admin', 'Purge'] },
                    { id: 'orders/list', status: 200, error: null, passed: true },
                ],
                unreadable: [],
                totals: { requests: 3, failed: 0, tests: 0, testsFailed: 0 },
                stopped: null,
                passed: true,
            },
        });
    });

    /** A fraction of a millisecond is noise: a report for a program carries whole ones. */
    it('times each request and the whole run in whole milliseconds', async () => {
        const run = await fixture.run({ path: 'orders' });
        const durations = run.ok
            ? [run.value.durationMs, ...run.value.steps.map((step) => step.durationMs)]
            : [];

        expect(durations).toHaveLength(4);
        expect(durations.every((ms) => Number.isInteger(ms) && ms >= 0)).toBe(true);
    });

    /** A terminal draws each request as it starts and as it ends: that is what it is told. */
    it('tells each request as it starts and as it ends', async () => {
        await fixture.run({ path: 'orders' });

        expect(fixture.events.map((event) => event.kind)).toEqual([
            'started',
            'finished',
            'started',
            'finished',
            'started',
            'finished',
        ]);
        expect(fixture.events[2]).toEqual({
            kind: 'started',
            id: 'orders/admin/purge',
            name: 'Purge',
            trail: ['Orders', 'Admin', 'Purge'],
            method: 'GET',
            index: 1,
            total: 3,
        });
        expect(fixture.events[5]).toMatchObject({ kind: 'finished', step: { id: 'orders/list' } });
    });

    it('runs only the folder it is pointed at', async () => {
        const run = await fixture.run({ path: 'orders/admin' });

        expect(urls()).toEqual(['/echo?step=purge']);
        expect(run.ok && run.value.steps.map((step) => step.id)).toEqual(['orders/admin/purge']);
    });

    it('runs one request, named with the collection above it', async () => {
        const run = await fixture.run({ path: 'orders/list' });

        expect(urls()).toEqual(['/echo?step=list']);
        expect(run.ok && run.value.steps[0]?.trail).toEqual(['Orders', 'List']);
    });

    it('refuses a target the collections do not hold', async () => {
        const run = await fixture.run({ path: 'orders/missing' });

        expect(run).toMatchObject({ ok: false, error: { code: 'not-found' } });
        expect(urls()).toEqual([]);
    });

    /** A target with nothing to send must not leave a CI green having run nothing. */
    it('refuses a target that holds no request, and sends nothing', async () => {
        await writeItem(fixture.server.root, WORKSPACE, 'orders/readme', {
            kind: 'note',
            name: 'Readme',
            tags: [],
            body: {},
        });

        const run = await fixture.run({ path: 'orders/readme' });

        expect(run).toMatchObject({ ok: false, error: { code: 'not-found' } });
        expect(run.ok ? '' : run.error.message).toBe('orders/readme holds no request to send.');
        expect(urls()).toEqual([]);
    });

    it('names a refused target as the person asked for it', async () => {
        const run = await fixture.run({ path: 'orders/missing', asked: 'Orders/Missing' });

        expect(run.ok ? '' : run.error.message).toBe(
            'The collections hold nothing at Orders/Missing.',
        );
    });

    it('leaves out the items that are not requests', async () => {
        await writeItem(fixture.server.root, WORKSPACE, 'orders/readme', {
            kind: 'note',
            name: 'Readme',
            tags: [],
            body: {},
        });

        const run = await fixture.run({ path: 'orders' });

        expect(run.ok && run.value.totals.requests).toBe(3);
    });
});

describe('the variables of a run', () => {
    it('hands what a script sets to the requests after it', async () => {
        await fixture.request('orders/create', {
            name: 'Create',
            url: '{{baseUrl}}/echo?step=create',
            headers: [{ key: 'X-Id', value: '42', enabled: true }],
            ...onResponse(
                "mandor.variables.set('orderId', mandor.response.json().headers['x-id']);",
            ),
        });
        await fixture.request('orders/list', {
            name: 'List',
            url: '{{baseUrl}}/echo?id={{orderId}}',
        });

        await fixture.run({ path: 'orders' });

        expect(urls().at(-1)).toBe('/echo?id=42');
    });

    it('never hands them to another run', async () => {
        await fixture.request('orders/create', {
            name: 'Create',
            url: '{{baseUrl}}/echo',
            ...onResponse("mandor.variables.set('orderId', '42');"),
        });
        await fixture.request('orders/list', {
            name: 'List',
            url: '{{baseUrl}}/echo?id={{orderId}}',
        });

        await fixture.run({ path: 'orders' });
        await fixture.run({ path: 'orders/list' });

        expect(urls().at(-1)).not.toContain('42');
    });

    it('starts from the values it is handed, above those of the environment', async () => {
        await fixture.request('orders/list', {
            name: 'List',
            url: '{{baseUrl}}/echo',
            headers: [{ key: 'X-Token', value: '{{token}}', enabled: true }],
        });

        await fixture.run({ path: 'orders/list', variables: { token: 'seeded' } });

        expect(fixture.server.received.at(-1)?.headers['x-token']).toBe('seeded');
    });

    it('refuses more values than a run may hold, and sends nothing', async () => {
        const variables = Object.fromEntries(
            Array.from({ length: 201 }, (_, index) => [`v${String(index)}`, 'x']),
        );

        const run = await fixture.run({ path: 'orders', variables });

        expect(run).toMatchObject({ ok: false, error: { code: 'bad-request' } });
        expect(urls()).toEqual([]);
    });
});

describe('the scripts of a run', () => {
    beforeEach(async () => {
        await fixture.request('orders/list', {
            name: 'List',
            url: '{{baseUrl}}/echo',
            ...onResponse(
                "mandor.test('is 200', () => { if (mandor.response.status !== 200) throw new Error('no'); });",
            ),
        });
    });

    it('counts the tests of each answer', async () => {
        const run = await fixture.run({ path: 'orders/list' });

        expect(run).toMatchObject({
            ok: true,
            value: {
                steps: [{ tests: [{ name: 'is 200', passed: true }], passed: true }],
                totals: { requests: 1, failed: 0, tests: 1, testsFailed: 0 },
            },
        });
    });

    it('keeps what the scripts wrote to the console with their request', async () => {
        await fixture.request('orders/list', {
            name: 'List',
            url: '{{baseUrl}}/echo',
            ...onResponse("console.log('seen', mandor.response.status);"),
        });

        const run = await fixture.run({ path: 'orders/list' });

        expect(run.ok && run.value.steps[0]?.logs).toEqual([{ level: 'log', text: 'seen 200' }]);
    });

    it('runs none when told to skip them', async () => {
        const run = await fixture.run({ path: 'orders/list', skipScripts: true });

        expect(run.ok && run.value.steps[0]?.tests).toEqual([]);
    });
});
