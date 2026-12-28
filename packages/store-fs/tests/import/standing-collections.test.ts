import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    createCollection,
    createWorkspace,
    standingCollections,
    writeFolderSettings,
    writeRepoTree,
} from '../../src/index.js';
import { itemFile } from '../../src/collection/collection-path.js';
import { existingResourcesOf } from '../../src/import/import-existing.js';

const origin = { kind: 'postman', sourceId: 'shop' } as const;

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-standing-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'shop', name: 'Shop', kind: 'sync' });
    await createCollection(root, 'shop', { id: 'api', name: 'API' });
    await createCollection(root, 'shop', { id: 'mine', name: 'Mine' });
    await writeFolderSettings(root, 'shop', 'api', { importOrigin: origin });
    await writeFile(itemFile(root, 'shop', 'api/broken'), 'not an item', 'utf8');
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('standingCollections', () => {
    it('lists each collection with who wrote it, in the order of the tree', async () => {
        expect(await standingCollections(root, 'shop')).toEqual([
            { route: 'api', name: 'API', origin },
            { route: 'mine', name: 'Mine', origin: undefined },
        ]);
    });

    it('answers nothing for a workspace with none', async () => {
        await createWorkspace(root, { id: 'empty', name: 'Empty', kind: 'sync' });

        expect(await standingCollections(root, 'empty')).toEqual([]);
    });
});

describe('the collections a plan looks at', () => {
    it('reads only the ones named, and none that is not there', async () => {
        const seen = await existingResourcesOf(root, 'shop', { collections: ['mine', 'gone'] });

        expect(seen.map((each) => each.route)).toEqual(['mine']);
    });

    it('reads them all when none is named', async () => {
        const seen = await existingResourcesOf(root, 'shop');

        expect(seen.map((each) => each.route)).toEqual(['api', 'mine']);
    });
});
