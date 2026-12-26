import { useMessages } from '@mandor/i18n';
import type { ImportRow } from '@mandor/ipc';
import { CardLink, RowLabel } from '@mandor/ui';
import { use } from 'react';

import { CardDoneMark } from '../../../card/components/card/CardDoneMark.js';
import { CardStateLine } from '../../../card/components/card/CardStateLine.js';
import { queueStop } from '../../lib/queue-stop.js';
import { leadsSomewhere } from '../../lib/queue-view.js';
import { QueueContext } from '../../queue-context.js';

type QueueDoneLineProps = {
    row: ImportRow;
    stop: boolean;
};

/** A document that is in: pressing it goes where it went, when there is somewhere to go. */
export function QueueDoneLine({ row, stop }: QueueDoneLineProps) {
    const messages = useMessages('import');
    const { open } = use(QueueContext);

    if (!leadsSomewhere(row)) {
        return <CardStateLine name={row.name} said={messages('queue.done')} state="done" />;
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
            <CardDoneMark />
            <RowLabel>{row.name}</RowLabel>
            <span className="sr-only">{messages('queue.done')}</span>
        </CardLink>
    );
}
