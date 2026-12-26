import type { ImportRow } from '@mandor/ipc';

/** Where the queue stands: nothing in it, something to do, everything in, or something left out. */
export type QueueStage = 'broken' | 'finished' | 'idle' | 'working';

export type QueueView = {
    /** How many documents are in, or how much of the only one there is. */
    count: { done: number; total: number };
    failed: number;
    /** How many documents were sent. */
    total: number;
    /** The rows the card lists, in the order main keeps them. */
    ids: readonly string[];
    /** How much of the whole has gone, from 0 to 1. */
    progress: number;
    stage: QueueStage;
    /** Those of them with something to press, which is where the arrows stop. */
    stops: readonly string[];
};

function runningShare({ written }: ImportRow): number {
    return written === null || written.total === 0 ? 0 : written.done / written.total;
}

/** How much of each row has gone; a state with no entry is not in the queue. */
const SHARE: Partial<Record<ImportRow['state'], (row: ImportRow) => number>> = {
    done: () => 1,
    failed: () => 1,
    running: runningShare,
    waiting: () => 0,
};

/** With something left out, only that is listed. */
const LISTED: Readonly<Record<QueueStage, (row: ImportRow) => boolean>> = {
    broken: (row) => row.state === 'failed',
    finished: () => true,
    idle: () => true,
    working: () => true,
};

const PROGRESS: Readonly<Record<QueueStage, (gone: number, total: number) => number>> = {
    broken: () => 0,
    finished: () => 1,
    idle: () => 0,
    working: (gone, total) => gone / total,
};

/** Whether pressing the row has somewhere to go: a collection, or a workspace of its own. */
export function leadsSomewhere({ holds, landed, state }: ImportRow): boolean {
    return (
        state === 'done' && landed !== null && (landed.collection !== null || holds === 'workspace')
    );
}

/** Whether the row has something to press: the way to where it went in, or another go at it. */
function isStop(row: ImportRow): boolean {
    return row.state === 'failed' || leadsSomewhere(row);
}

/** Documents, unless there is only one: «0 of 1» until the end says nothing of a long one. */
function countOf(rows: readonly ImportRow[]): QueueView['count'] {
    const inside = (rows.length === 1 ? rows[0]?.written : null) ?? { done: 0, total: 0 };

    return inside.total > 0
        ? inside
        : { done: rows.filter(({ state }) => state === 'done').length, total: rows.length };
}

function stageOf(total: number, over: boolean, failed: number): QueueStage {
    if (total === 0) {
        return 'idle';
    }

    if (!over) {
        return 'working';
    }

    return failed > 0 ? 'broken' : 'finished';
}

/** What the card says of the rows of the window: those that were sent to be written. */
export function queueView(
    ids: readonly string[],
    byId: Readonly<Record<string, ImportRow>>,
): QueueView {
    const rows = ids.flatMap((id) => {
        const row = byId[id];

        return row !== undefined && SHARE[row.state] !== undefined ? [row] : [];
    });
    const done = rows.filter((row) => row.state === 'done').length;
    const failed = rows.filter((row) => row.state === 'failed').length;
    const stage = stageOf(rows.length, done + failed === rows.length, failed);
    const gone = rows.reduce((sum, row) => sum + (SHARE[row.state]?.(row) ?? 0), 0);
    const listed = rows.filter(LISTED[stage]);

    return {
        count: countOf(rows),
        failed,
        total: rows.length,
        ids: listed.map((row) => row.id),
        progress: PROGRESS[stage](gone, rows.length),
        stage,
        stops: listed.filter(isStop).map((row) => row.id),
    };
}
