import type { CollectionNode } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { drawnTree, isOnItsWay, tabNode, type PendingChange } from '../../src/lib/drawn-tree.js';
import { TWO_FOLDERS } from '../support/two-folders.js';

const ITEM: CollectionNode = {
    kind: 'item',
    itemKind: 'message',
    name: 'Alta',
    path: 'pedidos/a1',
    tags: [],
};

const ADDING: PendingChange = {
    workspaceId: 'events',
    change: { kind: 'add', parent: 'pedidos', node: ITEM },
};

const REMOVING: PendingChange = {
    workspaceId: 'events',
    change: { kind: 'remove', path: 'envios' },
};

function stateWith(pending: PendingChange[]) {
    return {
        nodes: drawnTree(TWO_FOLDERS, 'events', pending),
        read: TWO_FOLDERS,
        pending,
        treeOf: 'events',
    };
}

describe('the tree on screen while changes wait for main (drawnTree)', () => {
    it('draws what waits over what was read, only for the workspace it was asked in', () => {
        expect(drawnTree(TWO_FOLDERS, 'events', [REMOVING])).toHaveLength(1);
        expect(drawnTree(TWO_FOLDERS, 'other', [REMOVING])).toBe(TWO_FOLDERS);
    });

    it('knows a node main has not made yet, which no tab may read off the disk', () => {
        expect(isOnItsWay(stateWith([ADDING]), 'pedidos/a1')).toBe(true);
        expect(isOnItsWay(stateWith([ADDING]), 'pedidos/pedido-creado')).toBe(false);
        expect(isOnItsWay(stateWith([]), 'pedidos/a1')).toBe(false);
    });

    it('keeps the tab of a node on its way out drawing it until main answers', () => {
        const state = stateWith([REMOVING]);

        expect(tabNode(state, 'envios/envio-creado')?.name).toBe('Envio creado');
        expect(tabNode(stateWith([]), 'nada')).toBeNull();
    });
});
