import { useMessages } from '@mandor/i18n';
import { CARD_LINE_HEIGHT, IconButton } from '@mandor/ui';
import type { MouseEvent } from 'react';

import { CardFailedLine } from '../../../card/components/card/CardFailedLine.js';
import { CardList } from '../../../card/components/card/CardList.js';
import { CardRow } from '../../../card/components/card/CardRow.js';
import type { ExportRun } from '../../export-run-store.js';
import { useExportRunActions } from '../../hooks/useExportRunActions.js';

/** What a row adds to its height to say under its name why. */
const REASON_HEIGHT = 20;

type ExportFailedListProps = {
    run: ExportRun;
};

/** Nothing was written: what was being exported, why, and another go at it. */
export function ExportFailedList({ run: { failure, name } }: ExportFailedListProps) {
    const messages = useMessages('export');
    const errors = useMessages('errors');
    const { retry } = useExportRunActions();
    const why = failure === null ? '' : errors(failure);

    function again(event: MouseEvent<HTMLButtonElement>): void {
        // Pressed with a key, the focus stays on the card: the button is about to go.
        if (event.detail === 0) {
            event.currentTarget.closest('section')?.focus();
        }

        retry();
    }

    return (
        <CardList
            ids={[name]}
            label={messages('run.list')}
            rowHeight={CARD_LINE_HEIGHT + REASON_HEIGHT}
            running={-1}
        >
            <CardRow state="failed">
                <CardFailedLine name={name} why={why}>
                    <IconButton
                        icon="refresh"
                        label={messages('run.retry', { name })}
                        onClick={again}
                    />
                </CardFailedLine>
            </CardRow>
        </CardList>
    );
}
