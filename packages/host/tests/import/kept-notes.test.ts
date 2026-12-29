import {
    collectionResourceOf,
    fingerprintOf,
    type ImportResource,
    type InteropRead,
} from '@mandor/interop-core';
import { createRequestItem } from '@mandor/schema';
import {
    applyImportPlan,
    buildImportPlan,
    createWorkspace,
    readItem,
    writeItem,
    writeRepoTree,
} from '@mandor/store-fs';
import { describe, expect, it } from 'vitest';

import { keptNotes } from '../../src/import/kept-notes.js';
import { createStandings } from '../../src/import/standings.js';
import { copiedRepo } from '../support/copied-repo.js';

const repo = copiedRepo(async (root) => {
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'shop', name: 'Shop', kind: 'sync' });
});

const collection = collectionResourceOf({
    name: 'Orders',
    origin: { kind: 'postman', sourceId: 'orders' },
});

const READ: InteropRead = { name: 'Orders', resources: [collection] };

const KEEPS = { stores: ['request'] as const, folderSettings: ['variables'] as const };

/** The collection with one request of this address. */
function readAt(url: string): InteropRead {
    const fields: Record<string, unknown> = {
        ...createRequestItem({ name: 'List' }),
        url,
    };

    delete fields['name'];

    const request: ImportResource = {
        place: 'item',
        route: `${collection.route}/list`,
        name: 'List',
        itemKind: 'request',
        fields,
        origin: {
            ...collection.origin,
            key: 'list',
            fingerprint: fingerprintOf({ name: 'List', ...fields }),
        },
        degradations: [],
    };

    return { name: 'Orders', resources: [collection, request] };
}

/** Imports the collection, has a person change the address, and reads the document again. */
async function editedAfterImport(): Promise<string> {
    const root = await repo();
    const { plan } = await buildImportPlan(root, readAt('/a'), {
        ...KEEPS,
        scope: 'collection',
        workspaceId: 'shop',
        held: new Map(),
    });
    const route = plan.entries.find(({ place }) => place === 'item')?.route ?? '';

    await applyImportPlan(root, 'shop', plan);

    const item = await readItem(root, 'shop', route);

    await writeItem(root, 'shop', route, {
        ...item,
        body: { ...item.body, url: '/mine' },
    });

    return root;
}

describe('what an update would leave as a person has it', () => {
    it('names each request with the parts both changed', async () => {
        const notes = await keptNotes(readAt('/b'), {
            root: await editedAfterImport(),
            workspaceId: 'shop',
            collections: [collection],
            standings: createStandings(),
            keeps: KEEPS,
        });

        expect(notes).toEqual([
            { code: 'keptAsYours', values: {}, kept: [{ name: 'List', parts: [{ part: 'url' }] }] },
        ]);
    });

    it('notes nothing of a document nobody edited', async () => {
        const root = await repo();
        const notes = await keptNotes(READ, {
            root,
            workspaceId: 'shop',
            collections: [collection],
            standings: createStandings(),
            keeps: KEEPS,
        });

        expect(notes).toEqual([]);
    });

    it('notes nothing of a workspace that cannot be read', async () => {
        const notes = await keptNotes(READ, {
            root: await repo(),
            workspaceId: 'gone',
            collections: [collection],
            standings: createStandings(),
            keeps: KEEPS,
        });

        expect(notes).toEqual([]);
    });
});
