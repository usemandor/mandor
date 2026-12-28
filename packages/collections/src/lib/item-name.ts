import { collectionStore } from '../collection-store.js';

import { tabNode, type TabTree } from './drawn-tree.js';
import { itemPartsOf } from './item-resource.js';

/**
 * The name an item goes by now, or none when the tree does not hold it. The tree hears every
 * rename; what a tab read off the file before one does not, and writing that would undo it.
 */
export function nameOnTree(tree: TabTree, resource: string): string | null {
    const parts = itemPartsOf(resource);

    return parts === null ? null : (tabNode(tree, parts.path)?.name ?? null);
}

/** The name to write or to say for an item, off the tree as it is at this moment. */
export function itemNameOf(resource: string, fallback: string): string {
    return nameOnTree(collectionStore.getState(), resource) ?? fallback;
}
