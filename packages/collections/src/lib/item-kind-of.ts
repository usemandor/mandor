import { collectionStore } from '../collection-store.js';
import { tabNode } from './drawn-tree.js';
import { isGroup } from './group-nodes.js';
import { itemPartsOf } from './item-resource.js';

/** The kind of the item a resource names, as the tree says it now; nothing for one that left it. */
export function itemKindOf(resource: string): string | undefined {
    const parts = itemPartsOf(resource);
    const node = tabNode(collectionStore.getState(), parts?.path ?? '');

    if (node === null || isGroup(node)) {
        return undefined;
    }

    return node.itemKind;
}
