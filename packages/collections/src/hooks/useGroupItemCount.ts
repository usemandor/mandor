import { useStore } from 'zustand';

import { collectionStore } from '../collection-store.js';
import { tabNode } from '../lib/drawn-tree.js';
import { itemPathsUnder } from '../lib/item-paths-under.js';

/** How many items hang from a collection or a folder, at any depth, as the tree shows it. */
export function useGroupItemCount(path: string): number {
    return useStore(collectionStore, (state) => {
        const node = tabNode(state, path);

        return node === null ? 0 : itemPathsUnder(node).length;
    });
}
