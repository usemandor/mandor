import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { type ImportPlan, type ImportResource, fingerprintOf } from '@mandor/interop-core';
import type { CollectionNode } from '@mandor/schema';

import {
    applyImportPlan,
    buildImportPlan,
    createWorkspace,
    readCollectionTree,
    readItem,
    renameItem,
    writeItem,
    writeRepoTree,
} from '../../src/index.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-by-key-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'shop', name: 'Shop', kind: 'sync' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

const ASK = {
    stores: ['request'],
    folderSettings: [],
    scope: 'collection',
    workspaceId: 'shop',
    held: new Map(),
} as const;

function document(
    summary: string,
    route: string,
    key: string,
    sourceId = 'shop',
): ImportResource[] {
    const fields = { method: 'GET', url: '{{baseUrl}}/orders' };
    const origin = { kind: 'openapi', sourceId } as const;

    return [
        {
            place: 'collection',
            itemKind: null,
            route: 'shop',
            name: 'Shop',
            fields: { name: 'Shop' },
            origin,
            degradations: [],
        },
        {
            place: 'item',
            itemKind: 'request',
            route: `shop/${route}`,
            name: summary,
            fields,
            origin: { ...origin, fingerprint: fingerprintOf({ name: summary, ...fields }), key },
            degradations: [],
        },
    ];
}

async function importOf(resources: ImportResource[]) {
    const built = await buildImportPlan(root, { name: 'Shop', resources }, ASK);

    await applyImportPlan(root, 'shop', built.plan);

    return built.plan;
}

function itemsUnder(nodes: readonly CollectionNode[]): string[] {
    return nodes.flatMap((node) =>
        node.kind === 'item' ? [node.path] : itemsUnder(node.children),
    );
}

async function itemRoutes(): Promise<string[]> {
    return itemsUnder((await readCollectionTree(root, 'shop')).nodes);
}

/** The route an item of the plan took: the collection of a new import gets an id of its own. */
function itemRouteOf(plan: ImportPlan): string {
    const item = plan.entries.find(({ place }) => place === 'item');

    return item?.route ?? '';
}

describe('importing a document again after a name changed', () => {
    it('updates the item a changed summary names, and leaves one file', async () => {
        const first = itemRouteOf(
            await importOf(document('List orders', 'list-orders', 'listOrders')),
        );
        const second = await importOf(document('List all orders', 'list-all-orders', 'listOrders'));

        expect(second.entries.map(({ class: kind }) => kind)).toEqual(['update', 'update']);
        expect(itemRouteOf(second)).toBe(first);
        expect(await itemRoutes()).toEqual([first]);
        expect(await readItem(root, 'shop', first)).toMatchObject({
            name: 'List all orders',
            origin: { key: 'listOrders' },
        });
    });

    it('keeps what a person added to an item they renamed, and makes no second item', async () => {
        const route = itemRouteOf(
            await importOf(document('List orders', 'list-orders', 'listOrders')),
        );

        await renameItem(root, 'shop', route, 'Mine');

        const written = await readItem(root, 'shop', route);

        await writeItem(root, 'shop', route, {
            ...written,
            body: { ...written.body, scripts: [{ phase: 'pre', code: 'mine()' }] },
        });

        const second = await importOf(document('List all orders', 'list-all-orders', 'listOrders'));

        expect(second.entries.find(({ place }) => place === 'item')).toMatchObject({
            class: 'update',
            route,
            selected: false,
        });
        expect(await itemRoutes()).toEqual([route]);
        expect(await readItem(root, 'shop', route)).toMatchObject({
            name: 'Mine',
            body: { scripts: [{ phase: 'pre', code: 'mine()' }] },
        });
    });

    it('does not cross two documents that name an operation alike', async () => {
        const mine = itemRouteOf(
            await importOf(document('List orders', 'list-orders', 'listOrders')),
        );
        const theirs = itemRouteOf(
            await importOf(document('List orders', 'list-orders', 'listOrders', 'billing')),
        );

        expect(theirs).not.toBe(mine);
        expect((await itemRoutes()).toSorted()).toEqual([mine, theirs].toSorted());
    });
});
