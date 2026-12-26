import type { IconName } from '@mandor/icons';

import type { ExportRun, RunStage } from '../export-run-store.js';

/** The title of the card, which is also what the status line says at each stage. */
export const RUN_TITLES = {
    failed: 'run.failed',
    finished: 'run.done',
    stopped: 'run.stopped',
    working: 'run.working',
} as const satisfies Record<RunStage, string>;

export const RUN_GLYPHS: Readonly<Record<RunStage, IconName>> = {
    failed: 'error',
    finished: 'check',
    stopped: 'stop',
    working: 'loading',
};

/** An export that ended on its own or was stopped leaves; one that failed waits to be told. */
export const RUN_LEAVES: Readonly<Record<RunStage, boolean>> = {
    failed: false,
    finished: true,
    stopped: true,
    working: false,
};

/** How many documents are in, out of how many. */
export function runCount({ documents }: ExportRun): { done: number; total: number } {
    return {
        done: documents.filter(({ state }) => state === 'done').length,
        total: documents.length,
    };
}

/** How much of the whole has gone, from 0 to 1; a failed one left nothing. */
export function runProgress(run: ExportRun): number {
    const { done, total } = runCount(run);

    return run.stage === 'failed' || total === 0 ? 0 : done / total;
}
