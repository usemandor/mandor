import { collectionStore } from '../collection-store.js';
import { isOnItsWay, tabNode } from './drawn-tree.js';
import { folderPartsOf } from './folder-resource.js';
import { itemPartsOf } from './item-resource.js';

/** Whether the tree that landed holds what the tab of an item or of a folder is open on. */
export function isInTree(resource: string): boolean {
    const parts = itemPartsOf(resource) ?? folderPartsOf(resource);
    const state = collectionStore.getState();

    return state.treeOf === parts?.workspaceId && tabNode(state, parts.path) !== null;
}

/** Whether an item left the tree of its workspace: one not read yet, or not on disk yet, has not. */
export function isItemGone(resource: string): boolean {
    const parts = itemPartsOf(resource);
    const state = collectionStore.getState();

    return (
        state.treeOf === parts?.workspaceId &&
        !isOnItsWay(state, parts.path) &&
        tabNode(state, parts.path) === null
    );
}
