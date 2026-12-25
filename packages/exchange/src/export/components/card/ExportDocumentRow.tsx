import { useMessages } from '@mandor/i18n';
import { useStore } from 'zustand';

import { CardRow } from '../../../card/components/card/CardRow.js';
import { CardStateLine } from '../../../card/components/card/CardStateLine.js';
import { exportRunStore } from '../../export-run-store.js';

/** What a row is said to be, by its state. */
const SAID = {
    done: 'run.rowDone',
    running: 'run.rowRunning',
    waiting: 'run.rowWaiting',
} as const;

type ExportDocumentRowProps = {
    index: number;
};

/**
 * One document of the export, by its name; one with none is the global variables. Of an export
 * that was stopped nothing stays on disk, whatever it had written.
 */
export function ExportDocumentRow({ index }: ExportDocumentRowProps) {
    const messages = useMessages('export');
    const document = useStore(exportRunStore, (state) => state.run?.documents[index]);
    const isStopped = useStore(exportRunStore, (state) => state.run?.stage === 'stopped');

    if (document === undefined) {
        return null;
    }

    return (
        <CardRow state={document.state}>
            <CardStateLine
                name={document.name ?? messages('run.globals')}
                said={messages(isStopped ? 'run.failed' : SAID[document.state])}
                state={document.state}
            />
        </CardRow>
    );
}
