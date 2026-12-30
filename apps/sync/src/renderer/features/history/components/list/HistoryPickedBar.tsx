import { useMessages } from '@mandor/i18n';
import { Button, IconButton } from '@mandor/ui';
import { useState } from 'react';
import { useStore } from 'zustand';

import { historyStore } from '../../history-store.js';
import { openComparison } from '../../lib/open-comparison.js';
import { selectHistoryFor } from '../../select-history-for.js';
import { HistoryDeleteDialog } from '../dialog/HistoryDeleteDialog.js';

type HistoryPickedBarProps = {
    workspaceId: string;
};

/** What can be done with the sends picked: compare two, delete them, or let go of them. */
export function HistoryPickedBar({ workspaceId }: HistoryPickedBarProps) {
    const labels = useMessages('history');
    const selected = useStore(
        historyStore,
        (state) => selectHistoryFor(workspaceId)(state).selected,
    );
    const [deleting, setDeleting] = useState(false);

    return (
        <div
            className="flex h-header min-w-0 shrink-0 items-center gap-gap-control px-pad-panel"
            data-part="history-toolbar"
        >
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                {labels('picked', { count: selected.length })}
            </span>
            <CompareButton selected={selected} workspaceId={workspaceId} />
            <IconButton
                icon="delete"
                label={labels('deleteSelected')}
                onClick={() => {
                    setDeleting(true);
                }}
            />
            <IconButton
                icon="close"
                label={labels('clearSelection')}
                onClick={() => {
                    historyStore.getState().clearSelected(workspaceId);
                }}
            />
            <HistoryDeleteDialog
                deleting={deleting ? 'selected' : null}
                onClose={() => {
                    setDeleting(false);
                }}
                workspaceId={workspaceId}
            />
        </div>
    );
}

/** Two sends are what a comparison needs: with any other number there is none to offer. */
function CompareButton({ selected, workspaceId }: HistoryPickedBarProps & { selected: string[] }) {
    const labels = useMessages('history');
    const [a, b] = selected;

    if (a === undefined || b === undefined) {
        return null;
    }

    return (
        <Button
            onClick={() => {
                openComparison(workspaceId, [a, b]);
            }}
            size="sm"
        >
            {labels('compare')}
        </Button>
    );
}
