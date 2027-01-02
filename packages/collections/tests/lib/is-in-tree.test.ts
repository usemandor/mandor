import { afterEach, describe, expect, it } from 'vitest';

import { collectionStore } from '../../src/collection-store.js';
import { folderResource } from '../../src/lib/folder-resource.js';
import { isInTree, isItemGone } from '../../src/lib/is-in-tree.js';
import { itemResource } from '../../src/lib/item-resource.js';

import { TWO_FOLDERS } from '../support/two-folders.js';

const ITEM = itemResource('local', 'events', 'pedidos/pedido-pagado');

afterEach(() => {
    collectionStore.getState().reset();
});

describe('whether the tree holds what a tab is open on', () => {
    it('holds an item and a folder of the tree that landed, and nothing that is gone', () => {
        expect(isInTree(ITEM)).toBe(false);

        collectionStore.getState().setNodes(TWO_FOLDERS, 'events');

        expect(isInTree(ITEM)).toBe(true);
        expect(isInTree(folderResource('local', 'events', 'pedidos'))).toBe(true);
        expect(isInTree(itemResource('local', 'events', 'pedidos/borrado'))).toBe(false);
        expect(isInTree('mandor://local/events/doc/9k2m4x7q1c3d')).toBe(false);
    });
});

describe('whether an item left the tree', () => {
    const GONE = itemResource('local', 'events', 'pedidos/borrado');

    it('says so only of an item the tree of its own workspace does not hold', () => {
        expect(isItemGone(GONE)).toBe(false);

        collectionStore.getState().setNodes(TWO_FOLDERS, 'another');

        expect(isItemGone(GONE)).toBe(false);

        collectionStore.getState().setNodes(TWO_FOLDERS, 'events');

        expect(isItemGone(GONE)).toBe(true);
        expect(isItemGone(ITEM)).toBe(false);
        expect(isItemGone('mandor://local/events/doc/9k2m4x7q1c3d')).toBe(false);
    });

    it('does not say it of one that stands in another place by now', () => {
        collectionStore.getState().setNodes(TWO_FOLDERS, 'events');

        expect(isItemGone(itemResource('local', 'events', 'envios/pedido-pagado'))).toBe(false);
    });
});
