import type { ConflictRow } from '@mandor/ipc';

/** The unchanged lines kept around a place to answer, to tell where it is. */
const CONTEXT = 3;

/** A shorter run than this reads faster than the line that would hide it. */
const WORTH_HIDING = 4;

/** A part nothing happened in shows whole up to this many lines. */
const SHORT_PART = 8;

function matters(row: ConflictRow): boolean {
    return 'units' in row || row.merged === true;
}

function shownOf(rows: readonly ConflictRow[]): boolean[] {
    const places = rows.flatMap((row, at) => (matters(row) ? [at] : []));

    if (places.length === 0) {
        return rows.map(() => rows.length <= SHORT_PART);
    }

    return rows.map((_row, at) => places.some((place) => Math.abs(place - at) <= CONTEXT));
}

/** The stretches of a part worth hiding, as where each starts and how many lines it takes. */
export function foldRuns(rows: readonly ConflictRow[]): Map<number, number> {
    const shown = shownOf(rows);
    const runs = new Map<number, number>();
    let start = 0;

    for (const [at, visible] of [...shown, true].entries()) {
        if (!visible) {
            continue;
        }

        if (at - start >= WORTH_HIDING) {
            runs.set(start, at - start);
        }

        start = at + 1;
    }

    return runs;
}
