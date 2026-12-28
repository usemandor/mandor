import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { arrangeOrder, readOrder } from '../../src/collection/collection-order.js';
import { createCollectionGroup } from '../../src/collection/create-collection-group.js';
import { createCollectionItem } from '../../src/collection/create-collection-item.js';
import { moveCollectionNode } from '../../src/collection/move-collection-node.js';
import { removeCollectionNode } from '../../src/collection/remove-collection-node.js';
import {
    collectionDir,
    createWorkspace,
    fileExists,
    folderDir,
    itemFile,
    writeRepoTree,
} from '../../src/index.js';
import { mountCollection, TWO_FOLDERS } from './support/mounted-collection.js';

let root: string;

const WORKSPACE = 'eventos-de-pagos';

/** A list left open: no reader of YAML can make an order of it. */
const BROKEN = 'order: [\n';

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-unreadable-order-'));

    await writeRepoTree(root, 'Mi repo');
    await createWorkspace(root, { id: WORKSPACE, name: 'Eventos de pagos', kind: 'async' });
    await mountCollection(root, WORKSPACE, TWO_FOLDERS);
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

async function breakFile(name: string): Promise<void> {
    await writeFile(join(collectionDir(root, WORKSPACE), name), BROKEN, 'utf8');
}

function textOf(name: string): Promise<string> {
    return readFile(join(collectionDir(root, WORKSPACE), name), 'utf8');
}

function itemExists(path: string): Promise<boolean> {
    return fileExists(itemFile(root, WORKSPACE, path));
}

/** An order nobody can read costs a position and never the operation, and nobody rewrites it. */
describe('changing the tree next to an order that cannot be read', () => {
    it('moves an item out of the folder, and lists it where it arrives', async () => {
        await breakFile('pedidos/collection.yaml');

        await moveCollectionNode(root, WORKSPACE, {
            from: 'pedidos/pedido-creado',
            kind: 'item',
            to: 'envios/pedido-creado',
        });

        expect(await itemExists('envios/pedido-creado')).toBe(true);
        expect(await readOrder(root, WORKSPACE, 'envios')).toEqual([
            'envio-creado',
            'pedido-creado',
        ]);
        expect(await textOf('pedidos/collection.yaml')).toBe(BROKEN);
    });

    it('moves an item into the folder, and takes it out of where it was', async () => {
        await breakFile('envios/collection.yaml');

        await moveCollectionNode(root, WORKSPACE, {
            from: 'pedidos/pedido-creado',
            kind: 'item',
            to: 'envios/pedido-creado',
        });

        expect(await itemExists('envios/pedido-creado')).toBe(true);
        expect(await readOrder(root, WORKSPACE, 'pedidos')).toEqual(['pedido-pagado']);
        expect(await textOf('envios/collection.yaml')).toBe(BROKEN);
    });

    it('renames an item among its siblings', async () => {
        await breakFile('pedidos/collection.yaml');

        await moveCollectionNode(root, WORKSPACE, {
            from: 'pedidos/pedido-creado',
            kind: 'item',
            to: 'pedidos/pedido-nuevo',
        });

        expect(await itemExists('pedidos/pedido-nuevo')).toBe(true);
        expect(await textOf('pedidos/collection.yaml')).toBe(BROKEN);
    });

    it('deletes a collection while the top order cannot be read', async () => {
        await breakFile('collections.yaml');

        await removeCollectionNode(root, WORKSPACE, 'envios');

        expect(await fileExists(folderDir(root, WORKSPACE, 'envios'))).toBe(false);
        expect(await textOf('collections.yaml')).toBe(BROKEN);
    });

    it('creates an item, answering with where it is', async () => {
        await breakFile('pedidos/collection.yaml');

        const path = await createCollectionItem(root, WORKSPACE, 'pedidos', {
            id: 'pedido-anulado',
            kind: 'message',
            name: 'Pedido anulado',
        });

        expect(path).toBe('pedidos/pedido-anulado');
        expect(await itemExists(path)).toBe(true);
        expect(await textOf('pedidos/collection.yaml')).toBe(BROKEN);
    });

    it('creates a collection, answering with where it is', async () => {
        await breakFile('collections.yaml');

        const path = await createCollectionGroup(root, WORKSPACE, '', {
            id: 'cobros',
            name: 'Cobros',
        });

        expect(path).toBe('cobros');
        expect(await fileExists(folderDir(root, WORKSPACE, path))).toBe(true);
        expect(await textOf('collections.yaml')).toBe(BROKEN);
    });

    it('still fails on anything that is not the order being unreadable', async () => {
        const arranged = arrangeOrder(root, WORKSPACE, 'pedidos', () => {
            throw new TypeError('not a disk problem');
        });

        await expect(arranged).rejects.toThrow(TypeError);
    });
});
