import { useMessages } from '@mandor/i18n';
import { EmptyState } from '@mandor/ui';
import { useStore } from 'zustand';

import { historyStore } from '../../history-store.js';
import { selectHistoryFor } from '../../select-history-for.js';
import { HistoryRows } from './HistoryRows.js';
import { HistoryToolbar } from './HistoryToolbar.js';

type HistoryListProps = {
    workspaceId: string;
};

/**
 * The sends of the workspace, newest first and grouped by day, under the band that narrows them.
 * Escape lets go of the picks, wherever in the list it is pressed.
 */
export function HistoryList({ workspaceId }: HistoryListProps) {
    const labels = useMessages('history');

    return (
        <section
            aria-label={labels('title')}
            className="flex h-full min-h-0 min-w-0 flex-col"
            data-part="history-list"
            onKeyDown={(event) => {
                // The keys of a menu or a dialog come through here too, and Escape there is theirs.
                const own =
                    event.target instanceof Node && event.currentTarget.contains(event.target);

                if (own && event.key === 'Escape') {
                    historyStore.getState().clearSelected(workspaceId);
                }
            }}
        >
            <HistoryToolbar workspaceId={workspaceId} />
            <HistoryListBody workspaceId={workspaceId} />
        </section>
    );
}

/** Until the first read answers it shows no «nothing yet»: the disk has not been asked. */
function HistoryListBody({ workspaceId }: HistoryListProps) {
    const labels = useMessages('history');
    const empty = useStore(historyStore, (state) => {
        const { loaded, older, summaries } = selectHistoryFor(workspaceId)(state);

        return loaded && older === null && summaries.length === 0;
    });

    if (empty) {
        return (
            <EmptyState description={labels('empty')} icon="send" title={labels('emptyTitle')} />
        );
    }

    return <HistoryRows workspaceId={workspaceId} />;
}
