import type { ErrorCode } from '@mandor/ipc';
import type { CollectionNode } from '@mandor/schema';
import { scopeToOrigin, withFolders, withoutBranch } from '@mandor/shell';
import { createStore, type StoreApi } from 'zustand/vanilla';

import { initialCollectionSlice, type CollectionSlice } from './collection.slice.js';
import { changeCollectionFolders } from './lib/collection-folders.js';
import { drawnTree, type PendingChange } from './lib/drawn-tree.js';
import { holdsRow } from './lib/holds-row.js';

type CollectionActions = {
    fold: (workspaceId: string, path: string, folded: boolean) => void;
    foldAll: (workspaceId: string) => void;
    foldInside: (workspaceId: string, path: string) => void;
    /** Opens the name field of a row made a moment ago, the one field Escape can take back. */
    nameJustMade: (path: string) => void;
    openExamples: (workspaceId: string, path: string, open: boolean) => void;
    /** Paints changes main has not confirmed, and lets go of them once it has or will not. */
    paint: (changes: readonly PendingChange[]) => void;
    drop: (changes: readonly PendingChange[]) => void;
    reset: () => void;
    setDeleting: (paths: readonly string[] | null) => void;
    setError: (error: ErrorCode | null) => void;
    /** Puts a tree on screen; `treeOf` names its workspace when it is one that was read. */
    setNodes: (nodes: CollectionNode[], treeOf?: string) => void;
    setReading: (reading: boolean) => void;
    setRenaming: (path: string | null) => void;
    setSelected: (paths: readonly string[]) => void;
};

type CollectionStore = CollectionActions & CollectionSlice;
export type CollectionStoreApi = StoreApi<CollectionStore>;

/** The list with the path in it when `listed`, and without it when not; once at most. */
function listedWith(list: readonly string[], path: string, listed: boolean): string[] {
    if (!listed) {
        return list.filter((each) => each !== path);
    }

    return list.includes(path) ? [...list] : [...list, path];
}

/**
 * The open examples of a workspace once those of every item inside `folder` are closed; with no
 * folder named, all of them. Closing a line closes what it holds.
 */
function examplesClosed(
    state: CollectionSlice,
    workspaceId: string,
    folder?: string,
): Pick<CollectionSlice, 'examplesOpen'> {
    const open = state.examplesOpen[workspaceId] ?? [];
    const kept = folder === undefined ? [] : open.filter((path) => !path.startsWith(`${folder}/`));

    return { examplesOpen: { ...state.examplesOpen, [workspaceId]: kept } };
}

/**
 * The tree on screen after what it is drawn from changed. It lets go of whatever it no longer
 * holds: a path deleted or moved away, or an example dropped from its item, stays out of the
 * selection, so no key pressed afterwards acts on a ghost.
 */
function redrawn(
    state: CollectionSlice,
    changed: Partial<Pick<CollectionSlice, 'pending' | 'read' | 'treeOf'>>,
): Partial<CollectionSlice> {
    const { pending, read, treeOf } = { ...state, ...changed };
    const nodes = drawnTree(read, treeOf, pending);
    const selected = state.selected.filter((path) => holdsRow(nodes, path));

    return { nodes, pending, read, selected, treeOf };
}

function actionsFor(set: CollectionStoreApi['setState']): CollectionActions {
    const actions: CollectionActions = {
        /**
         * Opens or closes one folder of one workspace; closing it closes everything it holds, so
         * opening it again shows its first level and nothing deeper.
         */
        fold: (workspaceId, path, isFolded) => {
            if (!isFolded) {
                changeCollectionFolders(workspaceId, (open) => withFolders(open, [path]));

                return;
            }

            changeCollectionFolders(workspaceId, (open) => withoutBranch(open, path));
            set((state) => examplesClosed(state, workspaceId, path));
        },
        /** Closes every line of the tree at once, the deep ones as well. */
        foldAll: (workspaceId) => {
            changeCollectionFolders(workspaceId, (open) => (open.length === 0 ? open : []));
            set((state) => examplesClosed(state, workspaceId));
        },
        /** Closes everything inside one group and leaves the group itself open on its first level. */
        foldInside: (workspaceId, path) => {
            changeCollectionFolders(workspaceId, (open) =>
                withFolders(withoutBranch(open, path), [path]),
            );
            set((state) => examplesClosed(state, workspaceId, path));
        },
        /** Shows or hides the examples of one item, as `fold` does for the children of a folder. */
        openExamples: (workspaceId, path, isOpen) => {
            set((state) => ({
                examplesOpen: {
                    ...state.examplesOpen,
                    [workspaceId]: listedWith(state.examplesOpen[workspaceId] ?? [], path, isOpen),
                },
            }));
        },
        reset: () => {
            set({ ...initialCollectionSlice(), ...actions }, true);
        },
        setDeleting: (paths) => {
            set({ deleting: paths === null ? null : [...paths] });
        },
        setError: (error) => {
            set({ error });
        },
        setNodes: (nodes, treeOf) => {
            set((state) => ({
                ...redrawn(state, { read: [...nodes], treeOf: treeOf ?? null }),
                // A name field left open is of the tree it was opened in, not of the one coming.
                ...(state.treeOf === null || state.treeOf === (treeOf ?? null)
                    ? {}
                    : { justMade: false, renaming: null }),
            }));
        },
        paint: (changes) => {
            set((state) => redrawn(state, { pending: [...state.pending, ...changes] }));
        },
        drop: (changes) => {
            set((state) =>
                redrawn(state, {
                    pending: state.pending.filter((each) => !changes.includes(each)),
                }),
            );
        },
        setReading: (reading) => {
            set({ reading });
        },
        nameJustMade: (path) => {
            set({ justMade: true, renaming: path });
        },
        setRenaming: (renaming) => {
            set({ justMade: false, renaming });
        },
        setSelected: (paths) => {
            set({ selected: [...paths] });
        },
    };

    return actions;
}

function createCollectionStore(): CollectionStoreApi {
    return createStore<CollectionStore>()((set) => {
        const actions = actionsFor(set);

        return { ...initialCollectionSlice(), ...actions };
    });
}

export const collectionStore = scopeToOrigin(createCollectionStore());
