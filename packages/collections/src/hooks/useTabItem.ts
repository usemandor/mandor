import type { CollectionNode } from '@mandor/schema';
import { useTab } from '@mandor/shell';
import { useStore } from 'zustand';

import { collectionStore } from '../collection-store.js';
import type { ItemLeaf } from '../item-leaf-registry.js';
import { isGroup } from '../lib/group-nodes.js';
import { isOnItsWay, tabNode } from '../lib/drawn-tree.js';
import { itemPartsOf } from '../lib/item-resource.js';
import { useItemLeaf } from './useItemLeaf.js';

type TabItem = {
    /** The node of the tree the tab is open on; nothing while the tree does not hold it. */
    item: Extract<CollectionNode, { kind: 'item' }> | undefined;
    /** The declared kind of that item; nothing for a kind this window does not draw. */
    leaf: ItemLeaf | undefined;
    /** Whether the tree of its workspace landed, so that a missing item is one that is gone. */
    read: boolean;
    resource: string;
};

/** The item a tab of the collection is open on, read off the tree, with the kind that draws it. */
export function useTabItem(): TabItem {
    const { resource } = useTab();
    const parts = itemPartsOf(resource);
    const path = parts?.path ?? '';
    const node = useStore(collectionStore, (state) => tabNode(state, path));
    // Not on disk yet: nothing is read for it, and it is not called gone.
    const coming = useStore(collectionStore, (state) => isOnItsWay(state, path));
    const read = useStore(
        collectionStore,
        (state) => !coming && state.treeOf === parts?.workspaceId,
    );
    const item = coming || node === null || isGroup(node) ? undefined : node;
    const leaf = useItemLeaf(item?.itemKind);

    return { item, leaf, read, resource };
}
