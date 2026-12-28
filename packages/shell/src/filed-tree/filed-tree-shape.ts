import type { PinArea, Result } from '@mandor/ipc';
import type { StoreApi } from 'zustand/vanilla';

import type { PinnedOrder } from '../tree/pinned-order.js';
import type { TreeChange } from '../tree/tree-change.js';
import type { TreeSpot } from '../tree/tree-spot.js';
import type { AheadStep } from '../writes/write-ahead.js';
import type { FiledActions } from './filed-actions.js';
import type { FiledSlice } from './filed-slice.js';

/** The store of a tree, as far as the lateral reads and writes it. */
export type FiledStore<N> = Pick<
    StoreApi<FiledSlice<N> & FiledActions<N>>,
    'getInitialState' | 'getState' | 'subscribe'
>;

/** The writes of folders and places of a tree, as its bridge offers them. */
type FiledDisk = {
    createFolder: (input: {
        workspaceId: string;
        parent: string;
        id: string;
        name: string;
    }) => Promise<Result<unknown>>;
    deleteFolder: (input: { workspaceId: string; folder: string }) => Promise<Result<unknown>>;
    move: (input: {
        workspaceId: string;
        from: string;
        parent: string;
        before: string | null;
    }) => Promise<Result<unknown>>;
};

export type FiledConfig<N> = {
    /** Names the pins of the tree, and what its drags carry. */
    area: PinArea;
    store: FiledStore<N>;
    /** What a node is pinned by, or nothing for one that cannot be. */
    pinKey: (node: N) => string | null;
    /** Reads the tree of a workspace and lands it in the store. */
    read: (workspaceId: string) => Promise<unknown>;
    /** Asked at each write: the bridge of a window is not the bridge of its load. */
    disk: () => FiledDisk;
    /** An empty folder as the tree draws it. */
    folder: (path: string, title: string) => N;
};

/** One tree of folders and named leaves of the lateral, and what every one of them does. */
export type FiledTree<N> = FiledConfig<N> & {
    pins: PinnedOrder<N>;
    /** A change of the tree: on screen in the same gesture, written behind it. */
    write: (workspaceId: string, steps: readonly AheadStep<TreeChange<N>>[]) => Promise<boolean>;
    /** The tree as it is drawn right now, pins on top. */
    drawn: () => readonly N[];
    /** Puts lines where they were left on the drawn tree. */
    placeDrawn: (workspaceId: string, lines: readonly N[], spot: TreeSpot) => void;
    /** Opens or closes a folder of a workspace. */
    fold: (workspaceId: string, path: string, folded: boolean) => void;
    /** Closes every folder of the tree of a workspace. */
    foldAll: (workspaceId: string) => void;
    /** Opens the folders that hide a line and takes it alone, so the tree can go to it. */
    showLine: (workspaceId: string, path: string) => void;
};
