import { useStore } from 'zustand';

import { historyStore } from '../../history-store.js';
import { selectHistoryFor } from '../../select-history-for.js';
import { HistoryFilterBar } from './HistoryFilterBar.js';
import { HistoryPickedBar } from './HistoryPickedBar.js';

type HistoryToolbarProps = {
    workspaceId: string;
};

/** The band over the list: what narrows it, or, with something picked, what to do with it. */
export function HistoryToolbar({ workspaceId }: HistoryToolbarProps) {
    const picking = useStore(
        historyStore,
        (state) => selectHistoryFor(workspaceId)(state).selected.length > 0,
    );

    if (picking) {
        return <HistoryPickedBar workspaceId={workspaceId} />;
    }

    return <HistoryFilterBar workspaceId={workspaceId} />;
}
