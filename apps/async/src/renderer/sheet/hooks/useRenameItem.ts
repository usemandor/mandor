import { collectionStore, nodeAt, renameCollectionNode } from '@mandor/collections';
import { parseResourceUri } from '@mandor/schema';

/** The rename of the item behind a sheet, the same one its row of the tree does. */
export function useRenameItem(resource: string): (name: string) => Promise<void> {
    return async (name) => {
        const parts = parseResourceUri(resource);

        if (parts.scope !== 'workspace') {
            return;
        }

        const node = nodeAt(collectionStore.getState().nodes, parts.path);

        if (node !== null) {
            await renameCollectionNode(parts.workspace, node, name);
        }
    };
}
