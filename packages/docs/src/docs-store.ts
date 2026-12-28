import { filedActions, scopeToOrigin, type FiledActions } from '@mandor/shell';
import type { DocNode } from '@mandor/schema';
import { createStore, type StoreApi } from 'zustand/vanilla';

import { initialDocsSlice, type DocsSlice } from './docs.slice.js';
import { drawnDocs } from './lib/drawn-docs.js';

type DocsActions = FiledActions<DocNode> & {
    beginRead: (resource: string) => boolean;
    endRead: (resource: string) => void;
    /** Lets go of the text of a file once its last tab is gone; the next tab reads it again. */
    forgetText: (resource: string) => void;
    reset: () => void;
    /** Asks the page of a doc to go to a section of it; none lets go of what was asked. */
    seekSection: (resource: string, section: string | null) => void;
    setText: (resource: string, text: string) => void;
};

type DocsStore = DocsActions & DocsSlice;
export type DocsStoreApi = StoreApi<DocsStore>;

function actionsFor(set: DocsStoreApi['setState'], get: () => DocsStore): DocsActions {
    const actions: DocsActions = {
        ...filedActions<DocNode>(set, drawnDocs),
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
