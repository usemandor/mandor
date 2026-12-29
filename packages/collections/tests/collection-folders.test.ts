import { shellStore } from '@mandor/shell';
import { afterEach, describe, expect, it } from 'vitest';

import { changeCollectionFolders, COLLECTION_TREE } from '../src/lib/collection-folders.js';

afterEach(() => {
    shellStore.getState().reset();
});

describe('the collections and folders a workspace keeps open', () => {
    it('are kept with the window, under the tree of the collections', () => {
        changeCollectionFolders('events', () => ['pedidos']);

        expect(shellStore.getState().openFolders['events']?.[COLLECTION_TREE]).toEqual(['pedidos']);
    });
});
