import { useMessages } from '@mandor/i18n';
import { IconButton } from '@mandor/ui';
import type { ComponentType, MouseEvent } from 'react';

import { useQueueActions } from '../../hooks/useQueueActions.js';
import type { QueueStage, QueueView } from '../../lib/queue-view.js';
import { queueStore } from '../../queue-store.js';

/** With something left out the count says nothing: the list below is what did not get in. */
const COUNTED: Readonly<Record<QueueStage, boolean>> = {
    broken: false,
    finished: true,
    idle: true,
    working: true,
};

type QueueHeaderProps = {
    title: string;
    view: QueueView;
};

/** What the card is about, how far it has gone, and what can be done with the whole queue. */
export function QueueHeader({ title, view }: QueueHeaderProps) {
    const messages = useMessages('import');
    const { done, stage, total } = view;
    const Actions = ACTIONS[stage];

    return (
        <header
            className="flex h-header shrink-0 items-center gap-gap-control ps-gap-group pe-pad-control"
            data-part="queue-header"
        >
            <strong className="text-sm font-semibold">{title}</strong>
            <span className="text-sm text-text-secondary tabular-nums">
                {COUNTED[stage] ? messages('queue.count', { done, total }) : null}
            </span>
            <span className="ms-auto flex items-center gap-gap-tight">
                <Actions />
            </span>
        </header>
    );
}

/** Puts the card away; the keyboard goes to the button that brings it back. */
function HideAction() {
    const messages = useMessages('import');

    function hide({ detail }: MouseEvent): void {
        queueStore.getState().flip();

        // Pressed with a key, the focus would be left nowhere.
        if (detail === 0) {
            document.querySelector<HTMLElement>('[data-part="queue-status"]')?.focus();
        }
    }

    return <IconButton icon="chevron-down" label={messages('queue.hide')} onClick={hide} />;
}

function WorkingActions() {
    const messages = useMessages('import');
    const { stop } = useQueueActions();

    return (
        <>
            <IconButton icon="stop" label={messages('queue.stop')} onClick={stop} />
            <HideAction />
        </>
    );
}

function BrokenActions() {
    const messages = useMessages('import');
    const { discard } = useQueueActions();

    return <IconButton icon="close" label={messages('queue.discard')} onClick={discard} />;
}

const ACTIONS: Readonly<Record<QueueStage, ComponentType>> = {
    broken: BrokenActions,
    finished: HideAction,
    idle: HideAction,
    working: WorkingActions,
};
