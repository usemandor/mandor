import type { ErrorCode } from '@mandor/ipc';
import { scopeToOrigin, type PendingOf } from '@mandor/shell';
import type { DocNode } from '@mandor/schema';
import { createStore, type StoreApi } from 'zustand/vanilla';

import { initialDocsSlice, type DocChange, type DocsSlice } from './docs.slice.js';
import { drawnDocs } from './lib/drawn-docs.js';

type DocsActions = {
    beginRead: (resource: string) => boolean;
    endRead: (resource: string) => void;
    /** Lets go of the text of a file once its last tab is gone; the next tab reads it again. */
    forgetText: (resource: string) => void;
    reset: () => void;
    /** Asks the page of a doc to go to a section of it; none lets go of what was asked. */
    seekSection: (resource: string, section: string | null) => void;
    setDeleting: (paths: readonly string[] | null) => void;
    setSelected: (paths: readonly string[]) => void;
    /** Opens or closes a folder of a workspace. */
    fold: (workspaceId: string, path: string, folded: boolean) => void;
    setTree: (nodes: DocNode[]) => void;
    /** Keeps what waits for main and draws the tree with it. */
    setPending: (pending: readonly PendingOf<DocChange>[]) => void;
    /** The workspace changed: the list of the last one is not the list of this one. */
    forgetDocs: () => void;
    setError: (error: ErrorCode | null, detail?: string) => void;
    setRenaming: (path: string | null) => void;
    /** Opens the name field of a line made a moment ago, the one field Escape can take back. */
    nameJustMade: (path: string) => void;
    setText: (resource: string, text: string) => void;
};

type DocsStore = DocsActions & DocsSlice;
export type DocsStoreApi = StoreApi<DocsStore>;

function actionsFor(set: DocsStoreApi['setState'], get: () => DocsStore): DocsActions {
    const actions: DocsActions = {
        /**
         * Claims the one read of a resource, and answers whether the caller got it. Two tabs on
         * one file mount together; the second is told no, because what it is waiting for is
         * already on its way for the first.
         */
        beginRead: (resource) => {
            const state = get();

            if (state.texts[resource] !== undefined || state.reading.includes(resource)) {
                return false;
            }

            set({ reading: [...state.reading, resource] });

            return true;
        },
        /** Lets go of the claim whether the read landed or failed, so a retry is possible. */
        endRead: (resource) => {
            set((state) => ({ reading: state.reading.filter((each) => each !== resource) }));
        },
        forgetText: (resource) => {
            set((state) => ({
                texts: Object.fromEntries(
                    Object.entries(state.texts).filter(([each]) => each !== resource),
                ),
            }));
        },
        reset: () => {
            set({ ...initialDocsSlice(), ...actions }, true);
        },
        seekSection: (resource, section) => {
            set({ sought: section === null ? null : { resource, section } });
        },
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
            set((state) => ({ onDisk, ...drawnDocs(onDisk, state.pending), listed: true }));
        },
        setPending: (pending) => {
            set((state) => ({ pending, ...drawnDocs(state.onDisk, pending) }));
        },
        forgetDocs: () => {
            set((state) => ({
                onDisk: [],
                ...drawnDocs([], state.pending),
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
        setText: (resource, text) => {
            set((state) => ({ texts: { ...state.texts, [resource]: text } }));
        },
    };

    return actions;
}

function createDocsStore(): DocsStoreApi {
    return createStore<DocsStore>()((set, get) => {
        const actions = actionsFor(set, get);

        return { ...initialDocsSlice(), ...actions };
    });
}

export const docsStore = scopeToOrigin(createDocsStore());
