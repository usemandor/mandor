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

/** One document of the export, by its name; one with none is the global variables. */
export function ExportDocumentRow({ index }: ExportDocumentRowProps) {
    const messages = useMessages('export');
    const document = useStore(exportRunStore, (state) => state.run?.documents[index]);

    if (document === undefined) {
        return null;
    }

    return (
        <CardRow state={document.state}>
            <CardStateLine
                name={document.name ?? messages('run.globals')}
                said={messages(SAID[document.state])}
                state={document.state}
            />
        </CardRow>
    );
}
