import { shellStore, withFolders } from '@mandor/shell';

/** The collections and folders a workspace keeps open, sorted. */
export function openFolders(workspaceId = 'events'): string[] {
    return [...(shellStore.getState().openFolders[workspaceId]?.['collections'] ?? [])].sort();
}

/** Leaves open the collections and folders a test starts with. */
export function openAlready(paths: readonly string[], workspaceId = 'events'): void {
    shellStore
        .getState()
        .changeOpenFolders(workspaceId, 'collections', (open) => withFolders(open, paths));
}
