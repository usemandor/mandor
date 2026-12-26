import { useMessages } from '@mandor/i18n';
import { CornerCard, ProgressLine } from '@mandor/ui';
import type { ComponentType } from 'react';
import { useStore } from 'zustand';

import { useCardLeave } from '../../../card/hooks/useCardLeave.js';
import { exportRunStore, type ExportRun, type RunStage } from '../../export-run-store.js';
import { useExportLand } from '../../hooks/useExportLand.js';
import { RUN_LEAVES, RUN_TITLES, runProgress } from '../../lib/run-words.js';
import { ExportCardHeader } from './ExportCardHeader.js';
import { ExportDocumentList } from './ExportDocumentList.js';
import { ExportFailedList } from './ExportFailedList.js';

/** What failed is one line about the whole export; the rest list its documents. */
const LISTS: Readonly<Record<RunStage, ComponentType<{ run: ExportRun }>>> = {
    failed: ExportFailedList,
    finished: ExportDocumentList,
    stopped: ExportDocumentList,
    working: ExportDocumentList,
};

/** The card of an export of several documents, while it was not put away. */
export function ExportCard() {
    const messages = useMessages('export');
    const run = useStore(exportRunStore, (state) => state.run);
    const hidden = useStore(exportRunStore, (state) => state.hidden);
    const land = useExportLand();
    const { card, leaving } = useCardLeave(run !== null && RUN_LEAVES[run.stage], land);

    if (run === null || hidden) {
        return null;
    }

    const title = messages(RUN_TITLES[run.stage]);
    const List = LISTS[run.stage];

    return (
        <CornerCard label={title} leaving={leaving} ref={card}>
            <ExportCardHeader run={run} title={title} />
            <ProgressLine label={messages('run.progress')} value={runProgress(run)} />
            <List run={run} />
        </CornerCard>
    );
}
