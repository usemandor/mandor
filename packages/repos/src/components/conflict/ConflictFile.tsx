import type { ConflictSummary } from '@mandor/ipc';
import { useMessages } from '@mandor/i18n';
import { Card, EmptyAction, EmptyActions, EmptyState } from '@mandor/ui';

import { useConflictRead, type ConflictReading } from '../../hooks/useConflictRead.js';
import { ConflictHeader } from './ConflictHeader.js';
import { ConflictLines } from './ConflictLines.js';
import { ConflictToolbar } from './ConflictToolbar.js';

type ConflictFileProps = { file: ConflictSummary; waiting: boolean };

/** One file: who made each side above, and the file itself with every place to answer. */
export function ConflictFile({ file, waiting }: ConflictFileProps) {
    const reading = useConflictRead(file, waiting);
    const messages = useMessages('conflicts');
    const name = file.name === '' ? messages('unnamedFile') : file.name;

    return (
        <>
            <Card aria-label={name} size="content">
                <ConflictHeader detail={reading.detail} name={name} waiting={waiting} />
            </Card>
            <Card>
                <ConflictDocument reading={reading} waiting={waiting} />
            </Card>
        </>
    );
}

type ConflictDocumentProps = { reading: ConflictReading; waiting: boolean };

/** The file as read, or why it is not on screen. */
function ConflictDocument({ reading, waiting }: ConflictDocumentProps) {
    const { detail, failed, retry } = reading;
    const messages = useMessages('conflicts');

    if (failed) {
        return (
            <EmptyState
                description={messages('readFailedHint')}
                icon="warning"
                title={messages('readFailed')}
            >
                <EmptyActions>
                    <EmptyAction icon="refresh" onClick={retry}>
                        {messages('retry')}
                    </EmptyAction>
                </EmptyActions>
            </EmptyState>
        );
    }

    if (detail === undefined) {
        return (
            <p className="p-pad-panel text-sm text-text-secondary" data-part="conflict-document">
                {messages(waiting ? 'reading' : 'doneBadge')}
            </p>
        );
    }

    return (
        <>
            <ConflictToolbar detail={detail} waiting={waiting} />
            <ConflictLines detail={detail} waiting={waiting} />
        </>
    );
}
