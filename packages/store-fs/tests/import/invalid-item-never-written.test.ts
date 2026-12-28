import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { ImportPlan, ImportPlanEntry } from '@mandor/interop-core';
import type { CollectionNode } from '@mandor/schema';

import {
    applyImportPlan,
    createWorkspace,
    readCollectionTree,
    writeRepoTree,
} from '../../src/index.js';
import { ImportItemInvalidError } from '../../src/import/import-item-invalid-error.js';
import { writeEntry } from '../../src/import/write-entry.js';
import type { WritableEntry } from '../../src/import/writable-entry.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-invalid-item-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'tienda', name: 'Tienda', kind: 'sync' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

const identity = { kind: 'postman', sourceId: 'abc' } as const;

function entryOf(
    place: 'collection' | 'item',
    route: string,
    kind: string | null,
    fields: Record<string, unknown>,
): ImportPlanEntry & WritableEntry {
    return {
        class: 'add',
        place,
        route,
        name: route,
        selected: true,
        resource: {
            place,
            itemKind: kind,
            route,
            name: route,
            fields,
            origin: identity,
            degradations: [],
        },
    };
}

function planOf(...entries: ImportPlanEntry[]): ImportPlan {
    return { identity, entries };
}

/** The paths of every item below some nodes of the tree, whatever the kind of each. */
function itemsBelow(nodes: readonly CollectionNode[]): string[] {
    return nodes.flatMap((node) => {
        if (node.kind === 'item') {
            return [node.path];
        }

        return itemsBelow(node.children);
    });
}

/** The paths of every item the workspace holds, whatever its kind. */
async function itemPaths(): Promise<string[]> {
    const { nodes } = await readCollectionTree(root, 'tienda');

    return itemsBelow(nodes);
}

describe('an item an import would file that no app opens', () => {
    it('is not written: its kind is not one that is read, and the plan answers with the reason', async () => {
        const applied = await applyImportPlan(
            root,
            'tienda',
            planOf(
                entryOf('collection', 'api', null, { name: 'api' }),
                entryOf('item', 'api/nota', 'note', { text: 'x' }),
                entryOf('item', 'api/lista', 'request', { url: 'https://api.test' }),
            ),
        );

        expect(applied).toEqual([
            { place: 'collection', route: 'api', ok: true },
            {
                place: 'item',
                route: 'api/nota',
                ok: false,
                reason: expect.stringContaining('"note"') as string,
            },
            { place: 'item', route: 'api/lista', ok: true },
        ]);
        expect(await itemPaths()).toEqual(['api/lista']);
    });

    it('is not written either when its body is not that of its kind, and the rest still go', async () => {
        const applied = await applyImportPlan(
            root,
            'tienda',
            planOf(
                entryOf('collection', 'api', null, { name: 'api' }),
                entryOf('item', 'api/rota', 'request', { url: 5 }),
                entryOf('item', 'api/lista', 'request', { url: 'https://api.test' }),
            ),
        );

        expect(applied.map(({ ok }) => ok)).toEqual([true, false, true]);
        expect(applied[1]).toMatchObject({
            reason: expect.stringContaining('body.url') as string,
        });
        expect(await itemPaths()).toEqual(['api/lista']);
    });

    it('is refused by the writer before it creates the empty item of its kind', async () => {
        await applyImportPlan(
            root,
            'tienda',
            planOf(entryOf('collection', 'api', null, { name: 'api' })),
        );

        const refused = writeEntry(root, 'tienda', entryOf('item', 'api/nota', 'note', {}));

        await expect(refused).rejects.toBeInstanceOf(ImportItemInvalidError);
        expect(await itemPaths()).toEqual([]);
    });
});
