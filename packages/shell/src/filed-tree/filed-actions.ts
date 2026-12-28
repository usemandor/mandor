import type { ErrorCode } from '@mandor/ipc';

import type { PendingOf } from '../tree/drawn-changes.js';
import type { TreeChange } from '../tree/tree-change.js';
import type { FiledSlice } from './filed-slice.js';

export type FiledActions<N> = {
    setDeleting: (paths: readonly string[] | null) => void;
    setSelected: (paths: readonly string[]) => void;
    /** Opens or closes a folder of a workspace. */
    fold: (workspaceId: string, path: string, folded: boolean) => void;
    setTree: (nodes: N[]) => void;
    /** Keeps what waits for main and draws the tree with it. */
    setPending: (pending: readonly PendingOf<TreeChange<N>>[]) => void;
    /** The workspace changed: the tree of the last one is not the tree of this one. */
    forgetTree: () => void;
    setError: (error: ErrorCode | null, detail?: string) => void;
    setRenaming: (path: string | null) => void;
    /** Opens the name field of a line made a moment ago, the one field Escape can take back. */
    nameJustMade: (path: string) => void;
};

/** What a store draws from the tree of disk and what waits: the nodes, and what it derives. */
export type FiledDrawing<N> = (
    onDisk: N[],
    pending: readonly PendingOf<TreeChange<N>>[],
) => { nodes: N[] };

type FiledPatch<N> = Partial<FiledSlice<N>>;

type FiledSet<N> = (patch: FiledPatch<N> | ((state: FiledSlice<N>) => FiledPatch<N>)) => void;

/** The actions every tree of the lateral shares, over the store of its feature. */
export function filedActions<N>(set: FiledSet<N>, draw: FiledDrawing<N>): FiledActions<N> {
    return {
        setDeleting: (paths) => {
            set({ deleting: paths });
        },
        setSelected: (paths) => {
            set({ selected: paths });
        },
        fold: (workspaceId, path, folded) => {
            set((state) => {
                const rest = (state.folded[workspaceId] ?? []).filter((each) => each !== path);
                const next = folded ? [...rest, path] : rest;

                return { folded: { ...state.folded, [workspaceId]: next } };
            });
        },
        setTree: (onDisk) => {
            set((state) => ({ onDisk, ...draw(onDisk, state.pending), listed: true }));
        },
        setPending: (pending) => {
            set((state) => ({ pending, ...draw(state.onDisk, pending) }));
        },
        forgetTree: () => {
            set((state) => ({
                onDisk: [],
                ...draw([], state.pending),
                selected: [],
                listed: false,
                justMade: false,
                renaming: null,
            }));
        },
        setError: (error, detail) => {
            set({ error, errorDetail: detail });
        },
        setRenaming: (path) => {
            set({ justMade: false, renaming: path });
        },
        nameJustMade: (path) => {
            set({ justMade: true, renaming: path });
        },
    };
}
