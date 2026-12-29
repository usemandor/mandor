import { shellStore, type OpenFolders } from '@mandor/shell';

/** What the tree of the collections is called where its open folders are kept. */
export const COLLECTION_TREE = 'collections';

/** Opens or closes collections and folders of a workspace. */
export function changeCollectionFolders(
    workspaceId: string,
    change: (open: OpenFolders) => OpenFolders,
): void {
    shellStore.getState().changeOpenFolders(workspaceId, COLLECTION_TREE, change);
}
