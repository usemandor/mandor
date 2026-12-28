import { useTreeRenameKey } from '@mandor/shell';
import type { RefObject } from 'react';

import { collectionStore } from '../collection-store.js';

/** F2 on the tree of the collections opens the name field of the focused row. */
export function useCollectionRenameKey(tree: RefObject<HTMLElement | null>): void {
    useTreeRenameKey(tree, (path) => {
        collectionStore.getState().setRenaming(path);
    });
}
