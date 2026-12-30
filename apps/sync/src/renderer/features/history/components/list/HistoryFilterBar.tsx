import { useMessages } from '@mandor/i18n';
import { SearchInput } from '@mandor/ui';
import { useStore } from 'zustand';

import { historyStore } from '../../history-store.js';
import { useHistoryNarrowing } from '../../hooks/useHistoryNarrowing.js';
import { sendsMatching } from '../../lib/history-filter.js';
import { selectHistoryFor } from '../../select-history-for.js';
import { HistoryMoreMenu } from './HistoryMoreMenu.js';
import { HistoryShowMenu } from './HistoryShowMenu.js';

type HistoryFilterBarProps = {
    workspaceId: string;
};

/** The field that searches the list, which sends it shows, and what else it can be asked. */
export function HistoryFilterBar({ workspaceId }: HistoryFilterBarProps) {
    const labels = useMessages('history');
    const query = useStore(historyStore, (state) => selectHistoryFor(workspaceId)(state).query);
    const show = useStore(historyStore, (state) => selectHistoryFor(workspaceId)(state).show);
    const { words } = useHistoryNarrowing(workspaceId);

    return (
        <div
            className="flex h-header min-w-0 shrink-0 items-center gap-gap-control px-pad-panel"
            data-part="history-toolbar"
        >
            <SearchInput
                className="min-w-0 flex-1"
                label={labels('filter')}
                onValueChange={(typed) => {
                    const narrowing = { query: typed, show };

                    historyStore
                        .getState()
                        .setNarrowing(workspaceId, narrowing, sendsMatching(narrowing, words));
                }}
                placeholder={labels('filter')}
                value={query}
            />
            <HistoryShowMenu workspaceId={workspaceId} />
            <HistoryMoreMenu workspaceId={workspaceId} />
        </div>
    );
}
