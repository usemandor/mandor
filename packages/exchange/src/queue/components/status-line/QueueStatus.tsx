import { Icon, type IconName } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import { StatusItem } from '@mandor/shell';
import { Button, cn } from '@mandor/ui';
import { useStore } from 'zustand';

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

const TONES: Readonly<Record<QueueStage, string>> = {
    broken: 'text-text-error',
    finished: '',
    idle: '',
    working: '',
};

const SPINS: Readonly<Record<QueueStage, '' | undefined>> = {
    broken: undefined,
    finished: undefined,
    idle: undefined,
    working: '',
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
        <Button
            aria-expanded={!hidden}
            className={cn('text-xs tabular-nums', !hidden && 'bg-surface-selected')}
            data-part="queue-status"
            onClick={flip}
            size="sm"
            variant="ghost"
        >
            <span
                aria-hidden="true"
                className={cn('flex items-center', TONES[stage])}
                data-spin={SPINS[stage]}
            >
                <Icon name={GLYPHS[stage]} size="sm" />
            </span>
            {STATUS_WORDS[stage](messages, view, hidden)}
        </Button>
    );
}
