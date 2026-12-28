import { success } from '@mandor/ipc';
import type { CollectionNode } from '@mandor/schema';
import { bridge } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { collectionStore } from '../../src/collection-store.js';
import { createCollectionNode } from '../../src/lib/create-collection-node.js';
import { placeCollectionNodes } from '../../src/lib/place-collection-nodes.js';
import { removeCollectionNodes } from '../../src/lib/remove-collection-nodes.js';
import { renameCollectionNode } from '../../src/lib/rename-collection-node.js';
import { TWO_FOLDERS } from '../support/two-folders.js';

const WORKSPACE = 'events';

const [ORDERS, SHIPMENTS] = TWO_FOLDERS as [
    CollectionNode & { kind: 'collection' },
    CollectionNode & { kind: 'collection' },
];
const [ORDER] = ORDERS.children as [CollectionNode];
const [SHIPMENT] = SHIPMENTS.children as [CollectionNode];

beforeEach(() => {
    collectionStore.getState().setNodes(TWO_FOLDERS, WORKSPACE);
});

afterEach(() => {
    vi.restoreAllMocks();
    collectionStore.getState().reset();
});

/** What each edit made from the tree leaves as it was, which is all that is not read again. */
const EDITS: [string, () => Promise<unknown>, string[]][] = [
    [
        'making a folder',
        () => createCollectionNode(WORKSPACE, { parent: 'pedidos', itemKind: null, name: 'Nueva' }),
        ['envios'],
    ],
    ['renaming an item', () => renameCollectionNode(WORKSPACE, ORDER, 'Otro'), ['envios']],
    [
        'moving an item to another collection',
        () => placeCollectionNodes(WORKSPACE, [ORDER], { parent: 'envios', before: null }),
        [],
    ],
    [
        'arranging the collections',
        () => placeCollectionNodes(WORKSPACE, [SHIPMENTS], { parent: '', before: 'pedidos' }),
        ['pedidos'],
    ],
    [
        'deleting items of two collections',
        () => removeCollectionNodes(WORKSPACE, [ORDER, SHIPMENT]),
        [],
    ],
];

describe('the collections an edit reads again', () => {
    it.each(EDITS)('%s reads the ones it touched', async (_edit, make, kept) => {
        const tree = vi.spyOn(bridge.collections, 'tree');
        const part = vi
            .spyOn(bridge.collections, 'part')
            .mockResolvedValue(success({ standing: ['pedidos', 'envios'], nodes: [] }));

        vi.spyOn(bridge.collections, 'create').mockResolvedValue(success('pedidos/nueva'));

        await make();

        expect(part).toHaveBeenCalledExactlyOnceWith({ kept, workspaceId: WORKSPACE });
        expect(tree).not.toHaveBeenCalled();
    });
});
