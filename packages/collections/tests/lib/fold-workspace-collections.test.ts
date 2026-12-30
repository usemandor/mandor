import type { CollectionNode } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { collectionStore } from '../../src/collection-store.js';
import { foldWorkspaceCollections } from '../../src/lib/fold-workspace-collections.js';
import { openAlready, openFolders } from '../support/open-folders.js';

const TREE: CollectionNode[] = [
    {
        kind: 'collection',
        name: 'Pedidos',
        path: 'pedidos',
        children: [{ kind: 'folder', name: 'Pagos', path: 'pedidos/pagos', children: [] }],
    },
];

beforeEach(() => {
    collectionStore.getState().setNodes(TREE);
    openAlready(['pedidos', 'pedidos/pagos']);
});

afterEach(() => {
    collectionStore.getState().reset();
    shellStore.getState().reset();
});

describe('folding the tree of the open workspace', () => {
    it('closes every line of the workspace that is open', () => {
        shellStore.setState({ activeWorkspaceId: 'events' });

        foldWorkspaceCollections();

        expect(openFolders()).toEqual([]);
    });

    it('closes nothing while no workspace is open', () => {
        shellStore.setState({ activeWorkspaceId: null });

        foldWorkspaceCollections();

        expect(openFolders()).toEqual(['pedidos', 'pedidos/pagos']);
    });
});
