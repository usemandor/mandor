import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { RequestItem } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { type RunFixture, startRunFixture } from './support/run-fixture.js';

let fixture: RunFixture;
let tea: string;

function form(key: string, enabled = true): RequestItem['body'] {
    return { type: 'form', fields: [{ enabled, key, kind: 'file', value: '' }] };
}

const BINARY: RequestItem['body'] = { type: 'binary', file: '' };

async function request(path: string, body: RequestItem['body'], tags: string[] = []) {
    await fixture.request(
        path,
        { name: path, method: 'POST', url: '{{baseUrl}}/echo', body },
        tags,
    );
}

/** Hands the run the tea file for each field named, and for the binary body when asked. */
function hand(fields: readonly string[], { body = false } = {}): void {
    const given = new Map(fields.map((field) => [field, [tea]]));

    fixture.place.files = { given: { fields: given, ...(body ? { body: tea } : {}) } };
}

async function refusalOf(path: string, include: string[] = []): Promise<string> {
    const tags = include.length === 0 ? undefined : { include, exclude: [] };
    const run = await fixture.run({ path, tags });

    expect(fixture.server.received).toEqual([]);
    expect(run).toMatchObject({ ok: false, error: { code: 'bad-request' } });

    return run.ok ? '' : run.error.message;
}

beforeEach(async () => {
    fixture = await startRunFixture();
    tea = join(fixture.server.root, '..', 'tea.txt');
    await writeFile(tea, 'green tea');
    await fixture.file('orders/collection.yaml', 'name: Orders\norder: [create, list]\n');
});

afterEach(async () => {
    await fixture.stop();
});

describe('a file handed to a run that no request of it takes', () => {
    it('refuses a field nobody has, naming the file fields there are and no path', async () => {
        await request('orders/create', form('photo'));
        await request('orders/list', form('receipt'));
        hand(['otro']);

        const message = await refusalOf('orders');

        expect(message).toContain('"otro"');
        expect(message).toContain('"photo", "receipt"');
        expect(message).not.toContain('tea');
    });

    it('says when no request has a file field at all', async () => {
        await request('orders/create', { type: 'none' });
        hand(['otro']);

        await expect(refusalOf('orders/create')).resolves.toContain('none has a file field');
    });

    it('refuses the file of a body where no body is binary', async () => {
        await request('orders/create', form('photo'));
        hand([], { body: true });

        await expect(refusalOf('orders')).resolves.toContain('binary body');
    });

    it('does not count a field that is off, nor one of a request the tags leave out', async () => {
        await request('orders/create', form('photo', false), ['smoke']);
        await request('orders/list', form('receipt'));
        hand(['photo', 'receipt']);

        const message = await refusalOf('orders', ['smoke']);

        expect(message).toContain('"photo", "receipt"');
    });

    it('takes a field and a body that any request of the folder has', async () => {
        await request('orders/create', form('photo'));
        await request('orders/list', BINARY);
        hand(['photo'], { body: true });

        const run = await fixture.run({ path: 'orders' });

        expect(run).toMatchObject({ ok: true, value: { passed: true } });
        expect(fixture.server.received).toHaveLength(2);
    });

    it('says nothing when the run is handed no file', async () => {
        await request('orders/create', { type: 'none' });
        hand([]);

        await expect(fixture.run({ path: 'orders' })).resolves.toMatchObject({ ok: true });
    });

    it('does not judge when a request of the target does not read as one that is sent', async () => {
        await fixture.file('orders/create.yaml', 'kind: request\nname: create\nbody: nothing\n');
        hand(['otro']);

        await expect(fixture.run({ path: 'orders/create' })).resolves.toMatchObject({ ok: true });
    });

    it('does not judge a field whose name is a variable', async () => {
        await request('orders/create', form('{{part}}'));
        hand(['photo']);

        await expect(fixture.run({ path: 'orders' })).resolves.toMatchObject({ ok: true });
    });

    it('does not judge when a file under the target could not be read', async () => {
        await request('orders/create', form('photo'));
        await fixture.file('orders/list.yaml', 'kind: request\nname: [\n');
        hand(['otro']);

        await expect(fixture.run({ path: 'orders' })).resolves.toMatchObject({ ok: true });
    });
});
