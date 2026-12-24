import { collectionStore, itemTrail } from '@mandor/collections';
import { parseResourceUri } from '@mandor/schema';
import { useStore } from 'zustand';

/** The collection an item is kept in, by its name; empty while the tree has not said it. */
export function useCollectionName(resource: string): string {
    const path = pathOf(resource);

    return useStore(collectionStore, (state) => itemTrail(state.nodes, path)[0] ?? '');
}

/** Where the item sits in its workspace; nowhere for one that belongs to no workspace. */
function pathOf(resource: string): string {
    const parts = parseResourceUri(resource);

    if (parts.scope !== 'workspace') {
        return '';
    }

    return parts.path;
}
