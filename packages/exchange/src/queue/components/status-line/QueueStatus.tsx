import type { IconName } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import { StatusItem } from '@mandor/shell';
import { useStore } from 'zustand';

import { CardStatusButton } from '../../../card/components/status-line/CardStatusButton.js';
import { useQueue } from '../../hooks/useQueue.js';
import type { QueueStage } from '../../lib/queue-view.js';
import { STATUS_WORDS } from '../../lib/status-words.js';
import { queueStore } from '../../queue-store.js';

const GLYPHS: Readonly<Record<QueueStage, IconName>> = {
    broken: 'error',
    finished: 'check',
    idle: 'check',
    working: 'loading',
};

/** The piece of the status line that brings the card out and puts it away. */
export function QueueStatus() {
    return (
        <StatusItem id="import" order={5}>
            <QueueStatusButton />
        </StatusItem>
    );
}

/** What the queue is doing, in few words; with the card away, how far it has gone. */
function QueueStatusButton() {
    const messages = useMessages('import');
    const view = useQueue();
    const { stage } = view;
    const hidden = useStore(queueStore, (state) => state.hidden);
    const flip = useStore(queueStore, (state) => state.flip);

    if (stage === 'idle') {
        return null;
    }

    return (
        <CardStatusButton card="import" glyph={GLYPHS[stage]} hidden={hidden} onFlip={flip}>
            {STATUS_WORDS[stage](messages, view, hidden)}
        </CardStatusButton>
    );
}
