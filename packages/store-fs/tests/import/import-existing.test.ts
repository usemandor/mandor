import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { collectionFingerprint, fingerprintOf, claimOfHeld } from '@mandor/interop-core';

import {
    writeRepoTree,
    createWorkspace,
    createConnection,
    createCollectionFolder,
    createCollectionItem,
    collectionDir,
    listConnections,
    writeFolderSettings,
    writeItem,
    workspaceFile,
} from '../../src/index.js';
import { existingResourcesOf } from '../../src/import/import-existing.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-existing-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'pasarela', name: 'Pasarela', kind: 'async' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('existingResourcesOf', () => {
    it('answers nothing when the workspace is empty', async () => {
        expect(await existingResourcesOf(root, 'pasarela')).toEqual([]);
    });

    /** A workspace file that does not load is a warning elsewhere: here it holds no auth. */
    it('reads no auth of a workspace file it cannot load', async () => {
        await writeFile(workspaceFile(root, 'pasarela'), 'name: [\n');

        expect(await existingResourcesOf(root, 'pasarela')).toEqual([]);
    });

    it('lists connections, collections, folders and items as the plan names them', async () => {
        const origin = { kind: 'postman' as const, sourceId: 'coleccion@1' };

        await createConnection(root, 'pasarela', {
            id: 'produccion',
            name: 'produccion',
            url: 'wss://pasarela.example/v1',
            origin,
        });
        await createCollectionFolder(root, 'pasarela', '', { id: 'pedidos', name: 'Pedidos' });
        await createCollectionFolder(root, 'pasarela', 'pedidos', { id: 'sub', name: 'Sub' });
        await createCollectionItem(root, 'pasarela', 'pedidos/sub', {
            id: 'pedido',
            kind: 'message',
            name: 'Pedido',
        });
        await writeItem(root, 'pasarela', 'pedidos/sub/pedido', {
            kind: 'message',
            name: 'Pedido',
            tags: [],
            origin,
            body: { payload: '' },
        });

        const existing = await existingResourcesOf(root, 'pasarela');
        const { connections } = await listConnections(root, 'pasarela');

        expect(existing).toEqual([
            {
                place: 'connection',
                route: 'produccion',
                name: 'produccion',
                origin,
                fingerprint: claimOfHeld('connection', 'produccion', {
                    url: 'wss://pasarela.example/v1',
                    transport: 'websocket',
                }),
                fields: connections[0],
            },
            {
                place: 'collection',
                route: 'pedidos',
                name: 'Pedidos',
                origin: undefined,
                fingerprint: fingerprintOf({ name: 'Pedidos' }),
            },
            {
                place: 'folder',
                route: 'pedidos/sub',
                name: 'Sub',
                fingerprint: fingerprintOf({ name: 'Sub' }),
            },
            {
                place: 'item',
                route: 'pedidos/sub/pedido',
                name: 'Pedido',
                origin,
                fingerprint: claimOfHeld('item', 'Pedido', { payload: '' }),
                itemKind: 'message',
                fields: { payload: '' },
            },
        ]);
    });

    it('reads the name and the settings a folder holds, as a level is hashed', async () => {
        await createCollectionFolder(root, 'pasarela', '', { id: 'pedidos', name: 'Pedidos' });
        await createCollectionFolder(root, 'pasarela', 'pedidos', { id: 'sub', name: 'Sub' });
        await writeFolderSettings(root, 'pasarela', 'pedidos/sub', {
            description: 'All the orders',
        });

        const existing = await existingResourcesOf(root, 'pasarela');

        expect(existing.find(({ place }) => place === 'folder')).toEqual({
            place: 'folder',
            route: 'pedidos/sub',
            name: 'Sub',
            fingerprint: collectionFingerprint({ name: 'Sub', description: 'All the orders' }),
        });
    });

    /** A directory without its file is a folder all the same, and an update of it makes the file. */
    it('reads nothing of a folder whose file is missing, so no update of it tells nothing changes', async () => {
        await createCollectionFolder(root, 'pasarela', '', { id: 'pedidos', name: 'Pedidos' });
        await mkdir(join(collectionDir(root, 'pasarela'), 'pedidos', 'sub'), { recursive: true });

        const existing = await existingResourcesOf(root, 'pasarela');

        expect(existing.find(({ place }) => place === 'folder')).toEqual({
            place: 'folder',
            route: 'pedidos/sub',
            name: 'sub',
            fingerprint: undefined,
        });
    });

    it('reads the kind an item is stored as, which its fingerprint leaves out', async () => {
        await createCollectionFolder(root, 'pasarela', '', { id: 'pedidos', name: 'Pedidos' });
        await createCollectionItem(root, 'pasarela', 'pedidos', {
            id: 'pedido',
            kind: 'request',
            name: 'Pedido',
        });

        const existing = await existingResourcesOf(root, 'pasarela');

        expect(existing.find(({ place }) => place === 'item')?.itemKind).toBe('request');
    });

    it('reads the tags of an item as the import hashed them, so it does not look edited', async () => {
        const origin = { kind: 'bruno' as const, sourceId: 'c' };

        await createCollectionFolder(root, 'pasarela', '', { id: 'pedidos', name: 'Pedidos' });
        await createCollectionItem(root, 'pasarela', 'pedidos', {
            id: 'pedido',
            kind: 'request',
            name: 'Pedido',
        });
        await writeItem(root, 'pasarela', 'pedidos/pedido', {
            kind: 'request',
            name: 'Pedido',
            tags: [],
            origin,
            body: { url: 'u', tags: ['beta'] },
        });

        const existing = await existingResourcesOf(root, 'pasarela');

        expect(existing.find(({ place }) => place === 'item')?.fingerprint).toContain(
            `all=${fingerprintOf({ name: 'Pedido', url: 'u', tags: ['beta'] })};`,
        );
    });
});
