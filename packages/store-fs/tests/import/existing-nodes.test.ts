import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { existingNodesOf } from '../../src/import/existing-nodes.js';
import {
    createCollectionFolder,
    createCollectionItem,
    createWorkspace,
    writeRepoTree,
} from '../../src/index.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-existing-nodes-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'tienda', name: 'Tienda', kind: 'sync' });

    for (const id of ['envios', 'pedidos']) {
        await createCollectionFolder(root, 'tienda', '', { id, name: id });
        await createCollectionFolder(root, 'tienda', id, { id: 'sub', name: 'Sub' });
        await createCollectionItem(root, 'tienda', `${id}/sub`, {
            id: 'crear',
            kind: 'request',
            name: 'Crear',
        });
    }
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

async function placesOf(collections?: readonly string[]): Promise<string[]> {
    const nodes = await existingNodesOf(root, 'tienda', collections);

    return nodes.map(({ place, route }) => `${place} ${route}`);
}

describe('existingNodesOf', () => {
    it('gives every collection, each thing before what hangs from it', async () => {
        expect(await placesOf()).toEqual([
            'collection envios',
            'folder envios/sub',
            'item envios/sub/crear',
            'collection pedidos',
            'folder pedidos/sub',
            'item pedidos/sub/crear',
        ]);
    });

    it('gives only the collections that are named, and none when none is', async () => {
        expect(await placesOf(['pedidos', 'gone'])).toEqual([
            'collection pedidos',
            'folder pedidos/sub',
            'item pedidos/sub/crear',
        ]);
        expect(await placesOf([])).toEqual([]);
    });
});
