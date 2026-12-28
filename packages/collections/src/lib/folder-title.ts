import { collectionStore } from '../collection-store.js';
import { tabNode } from './drawn-tree.js';
import { folderPartsOf } from './folder-resource.js';

/** What the tab of a folder is called: the name of its node in the tree, never its path. */
export function folderTitle(resource: string): string {
    const parts = folderPartsOf(resource);

    if (parts === null) {
        return '';
    }

    return tabNode(collectionStore.getState(), parts.path)?.name ?? '';
}
