import { mkdtemp, readdir, rm, stat, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    collectionResourceOf,
    environmentFingerprint,
    fingerprintOf,
    type ImportPlan,
    type ImportResource,
} from '@mandor/interop-core';

import {
    applyImportPlan,
    buildImportPlan,
    createWorkspace,
    readItem,
    workspaceDir,
    writeItem,
    writeRepoTree,
} from '../../src/index.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-unchanged-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'shop', name: 'Shop', kind: 'sync' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

const ORIGIN = { kind: 'openapi', sourceId: 'shop' } as const;

const ASK = {
    stores: ['request'],
    folderSettings: ['description', 'variables', 'auth', 'headers'],
    scope: 'workspace',
    workspaceId: 'shop',
    held: new Map(),
} as const;

/** What an OpenAPI document of the shop says: a collection, a folder, a request and a server. */
function document(url = '{{baseUrl}}/orders'): ImportResource[] {
    const fields = { method: 'GET', url };
    const variables = [
        { name: 'baseUrl', value: 'https://shop.test', enabled: true, secret: false },
    ];

    return [
        collectionResourceOf({ name: 'Shop', description: 'Orders and payments', origin: ORIGIN }),
        {
            place: 'folder',
            itemKind: null,
            route: 'shop/orders',
            name: 'Orders',
            fields: { name: 'Orders', description: 'Everything about orders' },
            origin: ORIGIN,
            degradations: [],
        },
        {
            place: 'item',
            itemKind: 'request',
            route: 'shop/orders/list-orders',
            name: 'List orders',
            fields,
            origin: {
                ...ORIGIN,
                key: 'listOrders',
                fingerprint: fingerprintOf({ name: 'List orders', ...fields }),
            },
            degradations: [],
        },
        {
            place: 'environment',
            itemKind: null,
            route: 'production',
            name: 'Production',
            fields: { name: 'Production', variables },
            origin: {
                ...ORIGIN,
                fingerprint: environmentFingerprint({ name: 'Production', variables }),
            },
            degradations: [],
        },
    ];
}

async function planOf(resources: ImportResource[]): Promise<ImportPlan> {
    return (await buildImportPlan(root, { name: 'Shop', resources }, ASK)).plan;
}

async function importOf(resources: ImportResource[]): Promise<ImportPlan> {
    const plan = await planOf(resources);

    await applyImportPlan(root, 'shop', plan);

    return plan;
}

async function filesUnder(dir: string): Promise<string[]> {
    const found = await readdir(dir, { withFileTypes: true });
    const nested = await Promise.all(
        found.map(async (each) =>
            each.isDirectory() ? filesUnder(join(dir, each.name)) : [join(dir, each.name)],
        ),
    );

    return nested.flat();
}

const LONG_AGO = new Date('2001-01-01T00:00:00Z');

/** Dates every file of the workspace long ago: a file written again is dated now. */
async function datedLongAgo(): Promise<string[]> {
    const files = await filesUnder(workspaceDir(root, 'shop'));

    await Promise.all(files.map((file) => utimes(file, LONG_AGO, LONG_AGO)));

    return files;
}

async function rewritten(files: readonly string[]): Promise<string[]> {
    const times = await Promise.all(files.map(async (file) => (await stat(file)).mtimeMs));

    return files.filter((_file, index) => times[index] !== LONG_AGO.getTime());
}

function placesOf(plan: ImportPlan, wanted: (unchanged: boolean | undefined) => boolean) {
    return plan.entries.filter(({ unchanged }) => wanted(unchanged)).map(({ place }) => place);
}

describe('importing a document again that the workspace already holds', () => {
    it('plans every entry of what it just wrote as an update that changes nothing', async () => {
        await importOf(document());

        const again = await planOf(document());

        expect(again.entries.map(({ class: kind }) => kind)).toEqual([
            'update',
            'update',
            'update',
            'update',
        ]);
        expect(again.entries.map(({ unchanged }) => unchanged)).toEqual([true, true, true, true]);
    });

    it('writes none of them again and says each was left as it was', async () => {
        await importOf(document());

        const again = await planOf(document());
        const files = await datedLongAgo();
        const applied = await applyImportPlan(root, 'shop', again);

        expect(applied.map(({ ok, reason }) => ({ ok, reason }))).toEqual(
            again.entries.map(() => ({ ok: false, reason: 'unchanged' })),
        );
        expect(await rewritten(files)).toEqual([]);
    });

    it('writes only what the document changed', async () => {
        await importOf(document());

        const changed = await planOf(document('{{baseUrl}}/orders?limit=10'));
        const files = await datedLongAgo();
        const applied = await applyImportPlan(root, 'shop', changed);
        const item = changed.entries.find(({ place }) => place === 'item');

        expect(placesOf(changed, (unchanged) => unchanged !== true)).toEqual(['item']);
        expect(applied.filter(({ ok }) => ok).map(({ place }) => place)).toEqual(['item']);
        expect(await rewritten(files)).toHaveLength(1);
        expect(await readItem(root, 'shop', item?.route ?? '')).toMatchObject({
            body: { url: '{{baseUrl}}/orders?limit=10' },
        });
    });

    it('leaves what a person edited since as an update to read, not as one that changes nothing', async () => {
        const first = await importOf(document());
        const route = first.entries.find(({ place }) => place === 'item')?.route ?? '';
        const written = await readItem(root, 'shop', route);

        await writeItem(root, 'shop', route, {
            ...written,
            body: { ...written.body, url: '{{baseUrl}}/mine' },
        });

        const again = await planOf(document());
        const item = again.entries.find(({ place }) => place === 'item');

        expect(item).toMatchObject({ class: 'update', selected: false });
        expect(item).not.toHaveProperty('unchanged');
        expect(placesOf(again, (unchanged) => unchanged === true)).toEqual([
            'collection',
            'folder',
            'environment',
        ]);
    });

    it('writes the same updates when the plan does not mark them: the mark is what decides', async () => {
        await importOf(document());

        const again = await planOf(document());
        const unmarked = {
            ...again,
            entries: again.entries.map((entry) => ({ ...entry, unchanged: false })),
        };
        const files = await datedLongAgo();
        const applied = await applyImportPlan(root, 'shop', unmarked);

        expect(applied.every(({ ok }) => ok)).toBe(true);
        expect(await rewritten(files)).not.toEqual([]);
    });

    it('does not take the mark on an add for a reason to write nothing', async () => {
        const first = await planOf(document());
        const flagged = {
            ...first,
            entries: first.entries.map((entry) => ({ ...entry, unchanged: true })),
        };
        const applied = await applyImportPlan(root, 'shop', flagged);

        expect(applied.every(({ ok }) => ok)).toBe(true);
    });
});
