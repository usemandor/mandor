import { useMessages } from '@mandor/i18n';
import { IconButton } from '@mandor/ui';
import type { ComponentType } from 'react';

import { CardHeader } from '../../../card/components/card/CardHeader.js';
import { CardHideButton } from '../../../card/components/card/CardHideButton.js';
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
    const count = COUNTED[stage] ? messages('queue.count', { done, total }) : null;

    return (
        <CardHeader count={count} title={title}>
            <Actions />
        </CardHeader>
    );
}

function HideAction() {
    const messages = useMessages('import');

    return (
        <CardHideButton
            card="import"
            label={messages('queue.hide')}
            onHide={() => {
                queueStore.getState().flip();
            }}
        />
    );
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
