import { useMessages } from '@mandor/i18n';
import { IconButton } from '@mandor/ui';
import type { ComponentType } from 'react';

import { CardHeader } from '../../../card/components/card/CardHeader.js';
import { CardHideButton } from '../../../card/components/card/CardHideButton.js';
import { exportRunStore, type ExportRun, type RunStage } from '../../export-run-store.js';
import { useExportRunActions } from '../../hooks/useExportRunActions.js';
import { runCount } from '../../lib/run-words.js';

/** A count says something while it goes and once all is in. */
const COUNTED: Readonly<Record<RunStage, boolean>> = {
    failed: false,
    finished: true,
    stopped: false,
    working: true,
};

type ExportCardHeaderProps = {
    run: ExportRun;
    title: string;
};

/** What the card is about, how far it has gone, and what can be done with the export. */
export function ExportCardHeader({ run, title }: ExportCardHeaderProps) {
    const messages = useMessages('export');
    const count = COUNTED[run.stage] ? messages('run.count', runCount(run)) : null;
    const Actions = ACTIONS[run.stage];

    return (
        <CardHeader count={count} title={title}>
            <Actions />
        </CardHeader>
    );
}

function HideAction() {
    const messages = useMessages('export');

    return (
        <CardHideButton
            card="export"
            label={messages('run.hide')}
            onHide={() => {
                exportRunStore.getState().flip();
            }}
        />
    );
}

function WorkingActions() {
    const messages = useMessages('export');
    const { stop } = useExportRunActions();

    return (
        <>
            <IconButton icon="stop" label={messages('run.stop')} onClick={stop} />
            <HideAction />
        </>
    );
}

function FailedActions() {
    const messages = useMessages('export');
    const { discard } = useExportRunActions();

    return <IconButton icon="close" label={messages('run.discard')} onClick={discard} />;
}

const ACTIONS: Readonly<Record<RunStage, ComponentType>> = {
    failed: FailedActions,
    finished: HideAction,
    stopped: HideAction,
    working: WorkingActions,
};
