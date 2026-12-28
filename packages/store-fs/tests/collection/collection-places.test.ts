import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
    folderPlace,
    isFolder,
    itemPlace,
    nodePlaces,
    orderPlace,
} from '../../src/collection/collection-places.js';
import { folderDir, itemFile } from '../../src/collection/collection-path.js';

const ROOT = 'repo';
const WORKSPACE = 'api-de-pagos';
const COLLECTION = 'workspaces/api-de-pagos/collections';

describe('where a collection node sits in the repo', () => {
    it('names the file of an item, with the extension its path leaves out', () => {
        expect(itemPlace(ROOT, WORKSPACE, 'pedidos/pedido-creado')).toBe(
            `${COLLECTION}/pedidos/pedido-creado.yaml`,
        );
    });

    it('names the directory of a folder', () => {
        expect(folderPlace(ROOT, WORKSPACE, 'pedidos')).toBe(`${COLLECTION}/pedidos`);
    });

    it('keeps the order of the top level in the root file', () => {
        expect(orderPlace(ROOT, WORKSPACE, '')).toBe(`${COLLECTION}/collections.yaml`);
    });

    it('keeps the order of a folder in the file of that folder', () => {
        expect(orderPlace(ROOT, WORKSPACE, 'pedidos')).toBe(
            `${COLLECTION}/pedidos/collection.yaml`,
        );
    });

    it('refuses a path that climbs out of the collection', () => {
        expect(() => folderPlace(ROOT, WORKSPACE, '../../fuera')).toThrow();
    });

    /** A commit is handed every shape the name may have: what is not on disk, git leaves out. */
    it('names the node in its two shapes and the order that lists it, once each', () => {
        expect(nodePlaces(ROOT, WORKSPACE, 'pedidos/crear', 'pedidos/borrar')).toEqual([
            `${COLLECTION}/pedidos/crear.yaml`,
            `${COLLECTION}/pedidos/crear`,
            `${COLLECTION}/pedidos/collection.yaml`,
            `${COLLECTION}/pedidos/borrar.yaml`,
            `${COLLECTION}/pedidos/borrar`,
        ]);
    });
});

describe('telling a folder from an item on disk', () => {
    it('answers yes for a directory and no for an item or nothing', async () => {
        const root = await mkdtemp(join(tmpdir(), 'mandor-places-'));

        try {
            await mkdir(folderDir(root, WORKSPACE, 'pedidos'), { recursive: true });
            await writeFile(itemFile(root, WORKSPACE, 'pedidos/crear'), 'kind: request');

            expect(await isFolder(root, WORKSPACE, 'pedidos')).toBe(true);
            expect(await isFolder(root, WORKSPACE, 'pedidos/crear')).toBe(false);
            expect(await isFolder(root, WORKSPACE, 'pedidos/nada')).toBe(false);
        } finally {
            await rm(root, { recursive: true, maxRetries: 10, force: true });
        }
    });
});
