import { collectionStore } from '../collection-store.js';
import { tabNode } from './drawn-tree.js';
import { folderPartsOf } from './folder-resource.js';
import { itemPartsOf } from './item-resource.js';

/** Whether the tree that landed holds what the tab of an item or of a folder is open on. */
export function isInTree(resource: string): boolean {
    const parts = itemPartsOf(resource) ?? folderPartsOf(resource);
    const state = collectionStore.getState();

    return state.treeOf === parts?.workspaceId && tabNode(state, parts.path) !== null;
}
