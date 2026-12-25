import { useMessages } from '@mandor/i18n';
import { useEffect, useMemo } from 'react';

import { connectImportRows } from '../../../import/import-rows-store.js';
import { useOpenLanded, type Reveal } from '../../hooks/useOpenLanded.js';
import { useQueue } from '../../hooks/useQueue.js';
import { useQueueNews } from '../../hooks/useQueueNews.js';
import type { QueueView } from '../../lib/queue-view.js';
import { QueueContext } from '../../queue-context.js';
import { QueuePanel } from './QueuePanel.js';
import { QueueStatus } from '../status-line/QueueStatus.js';

type QueueCardProps = {
    onReveal: Reveal;
    /** A workspace of its own landed. */
    onWorkspaceLanded: (workspaceId: string) => Promise<void>;
};

/**
 * The import queue of the window, mounted once by the app: the card in the bottom corner, its
 * button on the status line and what is said aloud about it. It keeps the rows as main has them,
 * so a window loaded again finds what was going on.
 */
export function QueueCard({ onReveal, onWorkspaceLanded }: QueueCardProps) {
    const view = useQueue();
    const open = useOpenLanded(onReveal);
    const context = useMemo(() => ({ firstLink: view.firstLink, open }), [open, view.firstLink]);

    useEffect(() => connectImportRows(), []);
    useQueueNews(onWorkspaceLanded);

    return (
        <QueueContext value={context}>
            <QueueStatus />
            <QueueAnnouncer view={view} />
            <QueuePanel view={view} />
        </QueueContext>
    );
}

type QueueAnnouncerProps = {
    view: QueueView;
};

/**
 * What is read aloud: that it started, that something was left out and that it finished. Never a
 * document, which would talk over whoever goes on working.
 */
function QueueAnnouncer({ view }: QueueAnnouncerProps) {
    const messages = useMessages('import');
    const { failed, stage, total } = view;
    const said = {
        idle: () => '',
        working: () =>
            failed > 0
                ? messages('queue.failedCount', { count: failed })
                : messages('queue.started', { count: total }),
        broken: () => messages('queue.failedCount', { count: failed }),
        finished: () => messages('queue.over'),
    }[stage]();

    return (
        <p aria-live="polite" className="sr-only" data-part="queue-news">
            {said}
        </p>
    );
}
