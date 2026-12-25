import { useMessages } from '@mandor/i18n';
import type { ImportRow } from '@mandor/ipc';
import { IconButton } from '@mandor/ui';
import type { MouseEvent } from 'react';

import { CardFailedLine } from '../../../card/components/card/CardFailedLine.js';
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
        <CardFailedLine detail={detail} name={name} why={why}>
            <IconButton
                aria-description={detail}
                icon="refresh"
                label={messages('queue.retry', { name })}
                onClick={again}
                {...queueStop(id, stop)}
            />
        </CardFailedLine>
    );
}
