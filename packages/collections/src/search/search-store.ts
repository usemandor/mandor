import { scopeToOrigin } from '@mandor/shell';
import { createStore, type StoreApi } from 'zustand/vanilla';

import {
    initialSearchSlice,
    NOTHING_LEFT_OUT,
    type SearchLeftOut,
    type SearchSlice,
} from './search.slice.js';
import type { SearchHit } from './search-workspace.js';

type SearchActions = {
    reset: () => void;
    /** Lists the hits; what the files left out is said only when it is handed over with them. */
    setHits: (hits: SearchHit[], leftOut?: SearchLeftOut) => void;
};

type SearchStore = SearchActions & SearchSlice;
export type SearchStoreApi = StoreApi<SearchStore>;

function actionsFor(set: SearchStoreApi['setState']): SearchActions {
    const actions: SearchActions = {
        reset: () => {
            set({ ...initialSearchSlice(), ...actions }, true);
        },
        setHits: (hits, leftOut = NOTHING_LEFT_OUT) => {
            set({ hits: [...hits], ...leftOut });
        },
    };

    return actions;
}

export function createSearchStore(): SearchStoreApi {
    return createStore<SearchStore>()((set) => {
        const actions = actionsFor(set);

        return { ...initialSearchSlice(), ...actions };
    });
}

export const searchStore = scopeToOrigin(createSearchStore());
