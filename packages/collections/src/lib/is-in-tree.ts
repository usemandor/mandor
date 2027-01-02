import { collectionItemPaths, type CollectionNode, collectionPlace } from '@mandor/schema';

import { collectionStore } from '../collection-store.js';
import { isOnItsWay, tabNode } from './drawn-tree.js';
import { folderPartsOf } from './folder-resource.js';
import { itemPartsOf } from './item-resource.js';

function standsElsewhere(nodes: readonly CollectionNode[], path: string): boolean {
    const { name } = collectionPlace(path);

    return collectionItemPaths(nodes).some((each) => collectionPlace(each).name === name);
}

/** Whether the tree that landed holds what the tab of an item or of a folder is open on. */
export function isInTree(resource: string): boolean {
    const parts = itemPartsOf(resource) ?? folderPartsOf(resource);
    const state = collectionStore.getState();

    return state.treeOf === parts?.workspaceId && tabNode(state, parts.path) !== null;
}

/**
 * Whether an item left the tree of its workspace. One not read yet, or not on disk yet, has not,
 * and neither has one that stands somewhere else in it: whoever shows it follows it there.
 */
export function isItemGone(resource: string): boolean {
    const parts = itemPartsOf(resource);
    const state = collectionStore.getState();

    return (
        state.treeOf === parts?.workspaceId &&
        !isOnItsWay(state, parts.path) &&
        tabNode(state, parts.path) === null &&
        !standsElsewhere(state.read, parts.path)
    );
}
