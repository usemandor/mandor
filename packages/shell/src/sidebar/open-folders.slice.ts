import type { OpenFolders } from './open-folders.js';

/** The folders left open, by workspace and then by tree, as the session keeps them. */
export type OpenFoldersByWorkspace = Readonly<
    Record<string, Readonly<Record<string, OpenFolders>>>
>;

export type OpenFoldersSlice = { openFolders: OpenFoldersByWorkspace };

export type OpenFoldersActions = {
    /** Opens or closes folders of one tree; a change that changes nothing is not written down. */
    changeOpenFolders: (
        workspaceId: string,
        tree: string,
        change: (open: OpenFolders) => OpenFolders,
    ) => void;
};

/** A tree nobody opened anything of: one list, so a reader keeps the same one. */
export const NO_OPEN_FOLDERS: OpenFolders = [];

export function initialOpenFoldersSlice(): OpenFoldersSlice {
    return { openFolders: {} };
}

export function openFoldersActionsFor(
    get: () => OpenFoldersSlice,
    set: (partial: OpenFoldersSlice) => void,
    persist: () => void,
): OpenFoldersActions {
    return {
        changeOpenFolders: (workspaceId, tree, change) => {
            const { openFolders } = get();
            const open = openFolders[workspaceId]?.[tree] ?? NO_OPEN_FOLDERS;
            const next = change(open);

            if (next === open) {
                return;
            }

            set({
                openFolders: {
                    ...openFolders,
                    [workspaceId]: { ...openFolders[workspaceId], [tree]: next },
                },
            });
            persist();
        },
    };
}
