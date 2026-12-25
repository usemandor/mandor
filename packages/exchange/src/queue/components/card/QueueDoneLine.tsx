import { CheckIcon } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import type { ImportRow } from '@mandor/ipc';
import { CardLink, RowLabel } from '@mandor/ui';
import { use } from 'react';

import { queueStop } from '../../lib/queue-stop.js';
import { leadsSomewhere } from '../../lib/queue-view.js';
import { QueueContext } from '../../queue-context.js';

type QueueDoneLineProps = {
    row: ImportRow;
    stop: boolean;
};

/** A document that is in: pressing it goes where it went, when there is somewhere to go. */
export function QueueDoneLine({ row, stop }: QueueDoneLineProps) {
    const { open } = use(QueueContext);

    if (!leadsSomewhere(row)) {
        return (
            <div
                className="flex min-h-crumb items-center gap-gap-icon-text border border-transparent ps-2.5 pe-1 text-sm text-text-secondary"
                data-part="queue-line"
            >
                <DoneMark />
                <RowLabel>{row.name}</RowLabel>
                <DoneWord />
            </div>
        );
    }

    return (
        <CardLink
            onClick={() => {
                if (row.landed !== null) {
                    open(row.landed);
                }
            }}
            {...queueStop(row.id, stop)}
        >
            <DoneMark />
            <RowLabel>{row.name}</RowLabel>
            <DoneWord />
        </CardLink>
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
