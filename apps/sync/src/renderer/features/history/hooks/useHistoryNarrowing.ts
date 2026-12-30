import { collectionStore } from '@mandor/collections';
import { useMessages } from '@mandor/i18n';
import type { CollectionNode } from '@mandor/schema';
import { useMemo } from 'react';
import { useStore } from 'zustand';

import { historyStore } from '../history-store.js';
import type { FilterWords } from '../lib/history-filter.js';
import { filterChoicesOf } from '../lib/request-paths.js';
import { selectHistoryFor } from '../select-history-for.js';

/** While the tree on screen is that of another workspace, no request is found on it. */
const NO_NODES: readonly CollectionNode[] = [];

type HistoryNarrowing = {
    /** The requests the list can be narrowed to, under the names a person knows them by. */
    choices: ReturnType<typeof filterChoicesOf>;
    words: FilterWords;
};

/** What the filter of the list of a workspace offers and reads. */
export function useHistoryNarrowing(workspaceId: string): HistoryNarrowing {
    const labels = useMessages('history');
    const summaries = useStore(
        historyStore,
        (state) => selectHistoryFor(workspaceId)(state).summaries,
    );
    const nodes = useStore(collectionStore, (state) =>
        state.treeOf === workspaceId ? state.nodes : NO_NODES,
    );
    const choices = useMemo(() => filterChoicesOf(summaries, nodes), [summaries, nodes]);
    const words = useMemo(
        () => ({
            failed: labels('failed'),
            names: new Map(choices.map((choice) => [choice.value, choice.label])),
        }),
        [choices, labels],
    );

    return { choices, words };
}
