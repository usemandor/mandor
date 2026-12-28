import { useMessages } from '@mandor/i18n';
import { CheckIcon } from '@mandor/icons';
import { Button } from '@mandor/ui';

import { useConflictFile } from '../../hooks/useConflictFile.js';
import { conflictsPageStore } from '../../lib/conflicts-page-store.js';
import type { FlatRow } from '../../lib/flat-row.js';
import { sectionTitle } from '../../lib/section-title.js';

type ConflictChosenRowProps = { row: FlatRow<'chosen'> };

/** What stays in a place: which side it took, and the way back to the two of them. */
export function ConflictChosenRow({ row }: ConflictChosenRowProps) {
    const messages = useMessages('conflicts');
    const { theirs } = useConflictFile();
    const incoming = theirs === '' ? messages('incoming') : messages('theirs', { name: theirs });
    const words = {
        ours: messages('mine'),
        theirs: incoming,
        both: messages('choseBoth'),
    };

    return (
        <div
            className="flex min-w-0 items-center gap-gap-tight px-pad-panel py-1 text-xs text-text-secondary"
            data-part="conflict-chosen-row"
            data-pick={row.pick ?? 'none'}
        >
            <PickedMark row={row} />
            <span className="min-w-0 truncate">
                {row.pick === undefined ? messages('notChosen') : words[row.pick]}
            </span>
            <ChangeButton row={row} />
        </div>
    );
}

/** Done is said only of a place that has a side picked. */
function PickedMark({ row }: { row: FlatRow<'chosen'> }) {
    if (row.pick === undefined) {
        return null;
    }

    return (
        <span className="flex items-center text-text-success">
            <CheckIcon size="sm" />
        </span>
    );
}

function ChangeButton({ row }: { row: FlatRow<'chosen'> }) {
    const messages = useMessages('conflicts');
    const { id, focusRow } = useConflictFile();

    if (!row.changeable) {
        return null;
    }

    return (
        <span className="ms-auto shrink-0">
            <Button
                aria-label={messages('changeIn', { part: sectionTitle(messages, row.part) })}
                onClick={() => {
                    focusRow(row.key.replace(/:chosen$/, ':band:ours'));
                    conflictsPageStore.getState().clear(id, row.units);
                }}
                size="sm"
                variant="ghost"
            >
                {messages('change')}
            </Button>
        </span>
    );
}
