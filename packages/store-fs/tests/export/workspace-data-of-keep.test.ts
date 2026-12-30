import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { CollectionItem } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createCollectionFolder } from '../../src/collection/create-collection-folder.js';
import { createCollectionItem } from '../../src/collection/create-collection-item.js';
import { createCollection } from '../../src/collection/create-collection.js';
import { writeFolderSettings } from '../../src/collection/write-folder-settings.js';
import { writeItem } from '../../src/collection/write-item.js';
import { workspaceDataOf, type KeptItem } from '../../src/export/workspace-data-of.js';
import { writeRepoTree } from '../../src/repo/write-repo-tree.js';
import { createWorkspace } from '../../src/workspace/create-workspace.js';
import { WHOLE } from './support/ask.js';

let dir: string;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-data-keep-'));
    await writeRepoTree(dir, 'Demo');
    await createWorkspace(dir, { id: 'tienda', name: 'Tienda', kind: 'sync' });
    await createCollection(dir, 'tienda', { id: 'pagos', name: 'Pagos' });
});

afterEach(async () => {
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

async function addFolder(parent: string, id: string): Promise<void> {
    await createCollectionFolder(dir, 'tienda', parent, { id, name: id });
}

/** A request at `parent/id`, tagged as asked. */
async function addRequest(parent: string, id: string, tags: string[] = []): Promise<void> {
    const item: CollectionItem = {
        kind: 'request',
        name: id,
        tags,
        body: { method: 'GET', url: `https://api.test/${id}` },
    };

    await createCollectionItem(dir, 'tienda', parent, { id, kind: 'request', name: id });
    await writeItem(dir, 'tienda', `${parent}/${id}`, item);
}

function keeping(keep: (item: KeptItem) => boolean) {
    return workspaceDataOf(dir, 'tienda', { ...WHOLE, keep });
}

function namesOf(level: { items: readonly { name: string }[] } | undefined): string[] {
    return level?.items.map((item) => item.name) ?? [];
}

describe('workspaceDataOf: keeping only the items a question names', () => {
    it('asks once per item with its route and its tags, and leaves out the ones that answer false', async () => {
        await addFolder('pagos', 'ordenes');
        await addRequest('pagos/ordenes', 'alta', ['partner']);
        await addRequest('pagos/ordenes', 'baja');

        const asked: KeptItem[] = [];
        const data = await keeping((item) => {
            asked.push(item);

            return item.tags.includes('partner');
        });

        // The files are read together, so the first question is about whichever came first.
        expect(asked.toSorted((one, other) => one.path.localeCompare(other.path))).toEqual([
            { path: 'pagos/ordenes/alta', tags: ['partner'] },
            { path: 'pagos/ordenes/baja', tags: [] },
        ]);
        expect(namesOf(data.collections[0]?.folders[0])).toEqual(['alta']);
    });

    it('keeps by route: the items under a folder and none of its sibling', async () => {
        await addFolder('pagos', 'ordenes');
        await addFolder('pagos', 'ordenes-viejas');
        await addRequest('pagos/ordenes', 'alta');
        await addRequest('pagos/ordenes-viejas', 'vieja');

        const data = await keeping(({ path }) => path.startsWith('pagos/ordenes/'));

        expect(data.collections[0]?.folders.map((folder) => folder.name)).toEqual(['ordenes']);
    });

    it('drops a folder that is left with nothing, and the one that only held it', async () => {
        await addFolder('pagos', 'a');
        await addFolder('pagos/a', 'b');
        await addFolder('pagos', 'c');
        await addRequest('pagos/a/b', 'hondo');
        await addRequest('pagos/c', 'otro', ['partner']);

        const data = await keeping(({ tags }) => tags.includes('partner'));
        const [collection] = data.collections;

        expect(collection?.folders.map((folder) => folder.name)).toEqual(['c']);
    });

    it('drops a collection that is left with nothing', async () => {
        await createCollection(dir, 'tienda', { id: 'envios', name: 'Envios' });
        await addRequest('pagos', 'cobro');
        await addRequest('envios', 'ruta', ['partner']);

        const data = await keeping(({ tags }) => tags.includes('partner'));

        expect(data.collections.map((collection) => collection.name)).toEqual(['Envios']);
    });

    it('leaves a workspace with no collections when nothing is kept', async () => {
        await addRequest('pagos', 'cobro');

        const data = await keeping(() => false);

        expect(data.collections).toEqual([]);
    });

    it('keeps what a level declares, so a kept item still inherits the auth of its folder', async () => {
        await addFolder('pagos', 'ordenes');
        await writeFolderSettings(dir, 'tienda', 'pagos/ordenes', {
            auth: { type: 'bearer', token: 'de-la-carpeta' },
            headers: [{ key: 'X-Carpeta', value: '1', enabled: true }],
        });
        await addRequest('pagos/ordenes', 'alta', ['partner']);
        await addRequest('pagos/ordenes', 'baja');

        const data = await keeping(({ tags }) => tags.includes('partner'));
        const folder = data.collections[0]?.folders[0];

        expect(folder?.settings.auth).toEqual({ type: 'bearer', token: 'de-la-carpeta' });
        expect(folder?.settings.headers).toEqual([{ key: 'X-Carpeta', value: '1', enabled: true }]);
        expect(namesOf(folder)).toEqual(['alta']);
    });

    it('arranges what is left: a folder after an item is said again, one before is not', async () => {
        await addRequest('pagos', 'primero');
        await addFolder('pagos', 'ordenes');
        await addRequest('pagos/ordenes', 'alta');
        await writeFolderSettings(dir, 'tienda', 'pagos', { order: ['primero', 'ordenes'] });

        const both = await keeping(() => true);
        const folderOnly = await keeping(({ path }) => path.startsWith('pagos/ordenes/'));

        expect(both.collections[0]?.sequence).toEqual(['item', 'folder']);
        expect(folderOnly.collections[0]).not.toHaveProperty('sequence');
    });

    it('keeps the empty folders when no question is asked', async () => {
        await addFolder('pagos', 'vacia');

        const data = await workspaceDataOf(dir, 'tienda', WHOLE);

        expect(data.collections[0]?.folders.map((folder) => folder.name)).toEqual(['vacia']);
    });

    it('keeps an empty folder its route is asked for, and drops the others', async () => {
        await addFolder('pagos', 'vacia');
        await addFolder('pagos', 'otra');

        const data = await workspaceDataOf(dir, 'tienda', {
            ...WHOLE,
            keep: () => true,
            keepEmpty: (path) => path === 'pagos/vacia',
        });

        expect(data.collections[0]?.folders.map((folder) => folder.name)).toEqual(['vacia']);
    });
});
