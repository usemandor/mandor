import { CheckIcon } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import type { ImportRow } from '@mandor/ipc';
import { Button, cn, RowLabel } from '@mandor/ui';
import { use } from 'react';
import { useStore } from 'zustand';

import { leadsSomewhere } from '../../lib/queue-view.js';
import { QueueContext } from '../../queue-context.js';
import { queueStore } from '../../queue-store.js';

const LINE = 'flex min-h-crumb shrink-0 items-center gap-gap-icon-text ps-2.5 pe-1 text-sm';

type QueueDoneLineProps = {
    row: ImportRow;
};

/** A document that is in: pressing it goes where it went, when there is somewhere to go. */
export function QueueDoneLine({ row }: QueueDoneLineProps) {
    if (!leadsSomewhere(row)) {
        return (
            <li
                className={cn(LINE, 'border border-transparent text-text-secondary')}
                data-part="queue-row"
                data-state="done"
            >
                <DoneMark />
                <RowLabel>{row.name}</RowLabel>
                <DoneWord />
            </li>
        );
    }

    return (
        <li className="flex shrink-0 flex-col" data-part="queue-row" data-state="done">
            <DoneButton row={row} />
        </li>
    );
}

/** The row as a button, one of them the tab stop of the list. */
function DoneButton({ row }: QueueDoneLineProps) {
    const { firstLink, open } = use(QueueContext);
    const stop = useStore(queueStore, (state) => (state.line ?? firstLink) === row.id);

    return (
        <Button
            className={cn(LINE, 'h-auto w-full justify-start text-start text-text-secondary')}
            onClick={() => {
                if (row.landed !== null) {
                    open(row.landed);
                }
            }}
            onFocus={() => {
                queueStore.getState().setLine(row.id);
            }}
            size="sm"
            tabIndex={stop ? 0 : -1}
            variant="ghost"
        >
            <DoneMark />
            <RowLabel>{row.name}</RowLabel>
            <DoneWord />
        </Button>
    );
}

function DoneMark() {
    return (
        <span aria-hidden="true" className="flex size-4 shrink-0 items-center justify-center">
            <CheckIcon size="sm" />
        </span>
    );
}

/** The mark is a glyph, so the state is said for who does not see it. */
function DoneWord() {
    const messages = useMessages('import');

    return <span className="sr-only">{messages('queue.done')}</span>;
}
