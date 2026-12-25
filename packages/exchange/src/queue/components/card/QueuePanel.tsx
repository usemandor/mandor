import { useMessages } from '@mandor/i18n';
import { CornerCard, ProgressLine } from '@mandor/ui';
import { useStore } from 'zustand';

import { useQueueLeave } from '../../hooks/useQueueLeave.js';
import type { QueueStage, QueueView } from '../../lib/queue-view.js';
import { queueStore } from '../../queue-store.js';
import { QueueHeader } from './QueueHeader.js';
import { QueueList } from './QueueList.js';

const TITLES = {
    broken: 'queue.broken',
    finished: 'queue.working',
    idle: 'queue.working',
    working: 'queue.working',
} as const satisfies Record<QueueStage, string>;

/** What is left out is a list of its own, which starts at the top. */
const LISTS: Readonly<Record<QueueStage, string>> = {
    broken: 'broken',
    finished: 'queue',
    idle: 'queue',
    working: 'queue',
};

type QueuePanelProps = {
    view: QueueView;
};

/** The card while there is a queue and it was not put away. */
export function QueuePanel({ view }: QueuePanelProps) {
    const messages = useMessages('import');
    const hidden = useStore(queueStore, (state) => state.hidden);
    const { card, leaving } = useQueueLeave(view.stage === 'finished');
    const title = messages(TITLES[view.stage]);

    if (hidden || view.stage === 'idle') {
        return null;
    }

    return (
        <CornerCard label={title} leaving={leaving} ref={card}>
            <QueueHeader title={title} view={view} />
            <ProgressLine label={messages('queue.progress')} value={view.progress} />
            <QueueList ids={view.ids} key={LISTS[view.stage]} />
        </CornerCard>
    );
}
