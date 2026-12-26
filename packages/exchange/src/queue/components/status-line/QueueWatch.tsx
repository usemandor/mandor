import { useMessages } from '@mandor/i18n';
import { useEffect } from 'react';

import { CardNews } from '../../../card/components/card/CardNews.js';
import { connectImportRows } from '../../../import/import-rows-store.js';
import { useQueue } from '../../hooks/useQueue.js';
import { useQueueNews } from '../../hooks/useQueueNews.js';
import { QueueStatus } from './QueueStatus.js';

type QueueWatchProps = {
    /** A workspace of its own landed. */
    onWorkspaceLanded: (workspaceId: string) => Promise<void>;
};

/**
 * What of the import queue is there whether or not its card is: its button on the status line and
 * what is said aloud about it. It keeps the rows as main has them, so a window loaded again finds
 * what was going on.
 */
export function QueueWatch({ onWorkspaceLanded }: QueueWatchProps) {
    useEffect(() => connectImportRows(), []);
    useQueueNews(onWorkspaceLanded);

    return (
        <>
            <QueueStatus />
            <QueueSaid />
        </>
    );
}

/** That it started, that something was left out and that it finished. */
function QueueSaid() {
    const messages = useMessages('import');
    const { failed, stage, total } = useQueue();
    const said = {
        idle: () => '',
        working: () =>
            failed > 0
                ? messages('queue.failedCount', { count: failed })
                : messages('queue.started', { count: total }),
        broken: () => messages('queue.failedCount', { count: failed }),
        finished: () => messages('queue.over'),
    }[stage]();

    return <CardNews card="import">{said}</CardNews>;
}
