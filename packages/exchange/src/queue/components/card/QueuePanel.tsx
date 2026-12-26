import { useMessages } from '@mandor/i18n';
import { CornerCard, ProgressLine } from '@mandor/ui';
import { useMemo } from 'react';
import { useStore } from 'zustand';

import { useOpenLanded, type Reveal } from '../../hooks/useOpenLanded.js';
import { useQueue } from '../../hooks/useQueue.js';
import { useQueueLeave } from '../../hooks/useQueueLeave.js';
import type { QueueStage } from '../../lib/queue-view.js';
import { QueueContext } from '../../queue-context.js';
import { queueStore } from '../../queue-store.js';
import { QueueHeader } from './QueueHeader.js';
import { QueueList } from './QueueList.js';

const TITLES = {
    broken: 'queue.broken',
    finished: 'queue.done',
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
    onReveal: Reveal;
};

/** The card while there is a queue and it was not put away. */
export function QueuePanel({ onReveal }: QueuePanelProps) {
    const messages = useMessages('import');
    const view = useQueue();
    const hidden = useStore(queueStore, (state) => state.hidden);
    const open = useOpenLanded(onReveal);
    const context = useMemo(() => ({ open }), [open]);
    const { card, leaving } = useQueueLeave(view.stage);
    const title = messages(TITLES[view.stage]);

    if (hidden || view.stage === 'idle') {
        return null;
    }

    return (
        <QueueContext value={context}>
            <CornerCard label={title} leaving={leaving} ref={card}>
                <QueueHeader title={title} view={view} />
                <ProgressLine label={messages('queue.progress')} value={view.progress} />
                <QueueList key={LISTS[view.stage]} view={view} />
            </CornerCard>
        </QueueContext>
    );
}
