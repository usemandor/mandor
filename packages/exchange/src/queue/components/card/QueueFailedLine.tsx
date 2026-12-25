import { ErrorIcon } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import type { ImportRow } from '@mandor/ipc';
import { IconButton, RowLabel, Tooltip } from '@mandor/ui';
import type { MouseEvent } from 'react';

import { problemDetail, problemWords } from '../../../import/lib/problem-words.js';
import { useQueueActions } from '../../hooks/useQueueActions.js';
import { queueStop } from '../../lib/queue-stop.js';

type QueueFailedLineProps = {
    row: ImportRow;
    stop: boolean;
};

/** A document that did not get in: its name, why, and another go at it. */
export function QueueFailedLine({ row, stop }: QueueFailedLineProps) {
    const messages = useMessages('import');
    const { retry } = useQueueActions();
    const { id, name, problem } = row;
    const why = problem === null ? '' : problemWords(messages, problem);
    const detail = problemDetail(problem);

    function again(event: MouseEvent<HTMLButtonElement>): void {
        // Pressed with a key, the focus stays on the card: the button is about to go.
        if (event.detail === 0) {
            event.currentTarget.closest('section')?.focus();
        }

        retry(id);
    }

    return (
        <div
            className="flex items-start gap-gap-icon-text border border-transparent py-1 ps-2.5 pe-1 text-sm"
            data-part="queue-line"
        >
            <span
                aria-hidden="true"
                className="mt-0.5 flex size-4 shrink-0 items-center justify-center text-text-error"
            >
                <ErrorIcon size="sm" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col leading-5">
                <RowLabel>{name}</RowLabel>
                <FailedReason detail={detail} why={why} />
            </span>
            <IconButton
                aria-description={detail}
                icon="refresh"
                label={messages('queue.retry', { name })}
                onClick={again}
                {...queueStop(id, stop)}
            />
        </div>
    );
}

type FailedReasonProps = {
    detail: string | undefined;
    why: string;
};

/** Why, and in a tooltip what main adds about it when it has something to add. */
function FailedReason({ detail, why }: FailedReasonProps) {
    if (detail === undefined) {
        return <span className="text-text-secondary">{why}</span>;
    }

    return (
        <Tooltip content={detail}>
            <span className="text-text-secondary">{why}</span>
        </Tooltip>
    );
}
