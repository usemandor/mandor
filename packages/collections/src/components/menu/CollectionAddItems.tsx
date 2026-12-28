import { useMessages } from '@mandor/i18n';
import type { CollectionNode } from '@mandor/schema';
import { AddFolderItem, fireAndForget } from '@mandor/shell';

import { itemLeaves } from '../../item-leaf-registry.js';
import { createCollectionNode } from '../../lib/create-collection-node.js';
import { ItemKindItem } from './ItemKindItem.js';

type CollectionAddItemsProps = {
    node: CollectionNode;
    workspaceId: string;
    /** Brings the node into view first, for a menu drawn away from the tree. */
    onReachRow?: () => void;
};

/** What a collection or a folder can hold: one line per kind this window declared, and a folder. */
export function CollectionAddItems({ node, onReachRow, workspaceId }: CollectionAddItemsProps) {
    const messages = useMessages('collections');

    function create(itemKind: string | null, name: string): void {
        onReachRow?.();
        fireAndForget(createCollectionNode(workspaceId, { itemKind, name, parent: node.path }));
    }

    return (
        <>
            {itemLeaves().map((leaf) => (
                <ItemKindItem
                    key={leaf.id}
                    kind={leaf.id}
                    onSelect={(name) => {
                        create(leaf.id, name);
                    }}
                />
            ))}
            <AddFolderItem
                onSelect={() => {
                    create(null, messages('newFolder'));
                }}
            />
        </>
    );
}
