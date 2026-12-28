import type { CollectionNode } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { afterEach, describe, expect, it } from 'vitest';

import { collectionStore } from '../../src/collection-store.js';
import { collectionRows } from '../../src/lib/collection-rows.js';
import { expandCollectionRow } from '../../src/lib/expand-collection-row.js';
import { openFolders } from '../support/open-folders.js';

const TREE: CollectionNode[] = [
    {
        kind: 'collection',
        name: 'Acceso',
        path: 'acceso',
        children: [
            { kind: 'folder', name: 'Viejos', path: 'acceso/viejos', children: [] },
            {
                kind: 'item',
                itemKind: 'request',
                name: 'Login',
                path: 'acceso/login',
                examples: [{ key: 'Creado', name: 'Creado' }],
                tags: [],
            },
        ],
    },
];

const ROWS = collectionRows(TREE, ['acceso'], []);

afterEach(() => {
    collectionStore.getState().reset();
    shellStore.getState().reset();
});

describe('opening or closing a line of the tree', () => {
    it('opens a collection and a folder, and closing one closes what it holds', () => {
        expandCollectionRow('events', ROWS, 'acceso', true);
        expandCollectionRow('events', ROWS, 'acceso/viejos', true);

        expect(openFolders()).toEqual(['acceso', 'acceso/viejos']);

        expandCollectionRow('events', ROWS, 'acceso', false);

        expect(openFolders()).toEqual([]);
    });

    it('shows the examples of an item when opened, and hides them when closed', () => {
        expandCollectionRow('events', ROWS, 'acceso/login', true);

        expect(collectionStore.getState().examplesOpen['events']).toEqual(['acceso/login']);

        expandCollectionRow('events', ROWS, 'acceso/login', false);

        expect(collectionStore.getState().examplesOpen['events']).toEqual([]);
    });

    it('does nothing for the line of an example, or for one that is not there', () => {
        expandCollectionRow(
            'events',
            collectionRows(TREE, ['acceso'], ['acceso/login']),
            'acceso/login:Creado',
            true,
        );
        expandCollectionRow('events', ROWS, 'gone', true);

        expect([openFolders(), collectionStore.getState().examplesOpen]).toEqual([[], {}]);
    });
});
