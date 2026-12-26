import { useMessages } from '@mandor/i18n';
import { StatusItem } from '@mandor/shell';
import { useEffect } from 'react';
import { useStore } from 'zustand';

import { CardNews } from '../../../card/components/card/CardNews.js';
import { CardStatusButton } from '../../../card/components/status-line/CardStatusButton.js';
import { exportRunStore, type RunStage } from '../../export-run-store.js';
import { useExportLand } from '../../hooks/useExportLand.js';
import { RUN_GLYPHS, RUN_LEAVES, RUN_TITLES, runCount } from '../../lib/run-words.js';

/**
 * What of an export is there whether or not its card is: its button on the status line, next to
 * the one of the import, and what is said aloud. With the card away, an export that ends is let
 * go of at once.
 */
export function ExportWatch() {
    const stage = useStore(exportRunStore, (state) => state.run?.stage);
    const hidden = useStore(exportRunStore, (state) => state.hidden);
    const land = useExportLand();

    useEffect(() => {
        if (hidden && stage !== undefined && RUN_LEAVES[stage]) {
            land();
        }
    }, [hidden, land, stage]);

    return (
        <>
            <StatusItem id="export" order={6}>
                <ExportStatusButton />
            </StatusItem>
            <ExportSaid stage={stage} />
        </>
    );
}

/** What the export is doing, in few words; with the card away, how far it has gone. */
function ExportStatusButton() {
    const messages = useMessages('export');
    const run = useStore(exportRunStore, (state) => state.run);
    const hidden = useStore(exportRunStore, (state) => state.hidden);
    const flip = useStore(exportRunStore, (state) => state.flip);

    if (run === null) {
        return null;
    }

    const counted = hidden && run.stage === 'working';

    return (
        <CardStatusButton card="export" glyph={RUN_GLYPHS[run.stage]} hidden={hidden} onFlip={flip}>
            {counted
                ? messages('run.workingCount', runCount(run))
                : messages(RUN_TITLES[run.stage])}
        </CardStatusButton>
    );
}

/** That it started, that it was stopped and that it failed; its end is said by the notice. */
function ExportSaid({ stage }: { stage: RunStage | undefined }) {
    const messages = useMessages('export');
    const total = useStore(exportRunStore, (state) => state.run?.documents.length ?? 0);
    const said = {
        failed: () => messages('run.failed'),
        finished: () => '',
        idle: () => '',
        stopped: () => messages('run.stopped'),
        working: () => messages('run.started', { count: total }),
    }[stage ?? 'idle']();

    return <CardNews card="export">{said}</CardNews>;
}
