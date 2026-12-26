import { useMessages } from '@mandor/i18n';
import type { ImportRow } from '@mandor/ipc';

import { CardStateLine } from '../../../card/components/card/CardStateLine.js';

type QueuePendingLineProps = {
    row: ImportRow;
};

/** A document that waits, an empty circle, or one being written, a ring that turns. */
export function QueuePendingLine({ row }: QueuePendingLineProps) {
    const messages = useMessages('import');
    const running = row.state === 'running';

    return (
        <CardStateLine
            name={row.name}
            said={messages(running ? 'queue.running' : 'queue.waiting')}
            state={running ? 'running' : 'waiting'}
        />
    );
}
