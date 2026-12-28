import type { ErrorCode } from '@mandor/ipc';
import type { CollectionNode } from '@mandor/schema';
import { scopeToOrigin } from '@mandor/shell';
import { createStore, type StoreApi } from 'zustand/vanilla';

import { initialCollectionSlice, type CollectionSlice } from './collection.slice.js';
import { drawnTree, type PendingChange } from './lib/drawn-tree.js';
import { exampleItemPaths, groupPaths } from './lib/group-nodes.js';
import { childrenAt } from './lib/node-at.js';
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

/** The list with every one of the paths in it, each once, in the order they first came. */
function unionOf(list: readonly string[], paths: readonly string[]): string[] {
    return [...new Set([...list, ...paths])];
}

/**
 * The folds of a workspace once `folded` is what is closed above and everything under `nodes` is
 * closed too: every group at every depth and the examples of every item. Closing a line closes
 * what it holds, so opening it again shows its first level and nothing deeper.
 */
function closedUnder(
    state: CollectionSlice,
    workspaceId: string,
    nodes: readonly CollectionNode[],
    folded: readonly string[],
): Pick<CollectionSlice, 'examplesOpen' | 'folded'> {
    const closing = new Set(exampleItemPaths(nodes));
    const open = state.examplesOpen[workspaceId] ?? [];

    return {
        examplesOpen: {
            ...state.examplesOpen,
            [workspaceId]: open.filter((path) => !closing.has(path)),
        },
        folded: { ...state.folded, [workspaceId]: unionOf(folded, groupPaths(nodes)) },
    };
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
         * Opens or closes one folder of one workspace; closing it closes everything it holds.
         * Switching workspace and coming back finds the tree as it was left, which is why this
         * is not state of a component.
         */
        fold: (workspaceId, path, isFolded) => {
            set((state) =>
                closedUnder(
                    state,
                    workspaceId,
                    isFolded ? childrenAt(state.nodes, path) : [],
                    listedWith(state.folded[workspaceId] ?? [], path, isFolded),
                ),
            );
        },
        /** Closes every line of the tree at once, the deep ones as well. */
        foldAll: (workspaceId) => {
            set((state) =>
                closedUnder(state, workspaceId, state.nodes, state.folded[workspaceId] ?? []),
            );
        },
        /** Closes everything inside one group and leaves the group itself open on its first level. */
        foldInside: (workspaceId, path) => {
            set((state) =>
                closedUnder(
                    state,
                    workspaceId,
                    childrenAt(state.nodes, path),
                    listedWith(state.folded[workspaceId] ?? [], path, false),
                ),
            );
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
