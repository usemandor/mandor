import type { PartLine } from '../parts/file-part.js';
import { lineDiff } from '../parts/line-diff.js';
import { lineKeys } from '../parts/line-key.js';

/** Where in the lines of ours some units show, and what stands there with theirs kept. */
export type Span = { units: string[]; start: number; end: number; theirs: PartLine[] };

/** Whether a line goes on with the row above it: it reads only beside the line it hangs from. */
export type Continues = (line: PartLine | undefined) => boolean;

function alone(): boolean {
    return false;
}

/** How many lines a stretch grows backwards to start on a row, the same in both versions. */
function backTo(
    ours: readonly PartLine[],
    other: readonly PartLine[],
    [at, otherAt]: [number, number],
    continues: Continues,
): number {
    let back = 0;

    while (at - back > 0 && (continues(ours[at - back]) || continues(other[otherAt - back]))) {
        back += 1;
    }

    return back;
}

/** And forwards, to leave no line of the last row out. */
function onTo(
    ours: readonly PartLine[],
    other: readonly PartLine[],
    [at, otherAt]: [number, number],
    continues: Continues,
): number {
    let on = 0;

    while (continues(ours[at + on]) || continues(other[otherAt + on])) {
        on += 1;
    }

    return on;
}

/** The one stretch from the first line a version changes to the last one, in whole rows. */
export function spanOf(
    units: string[],
    ours: readonly PartLine[],
    other: readonly PartLine[],
    continues: Continues = alone,
): Span | undefined {
    const changes = lineDiff(lineKeys(ours), lineKeys(other));
    const first = changes[0];
    const last = changes.at(-1);

    if (first === undefined || last === undefined) {
        return undefined;
    }

    const start: [number, number] = [first.before[0], first.after[0]];
    const end: [number, number] = [last.before[0] + last.before[1], last.after[0] + last.after[1]];
    const back = backTo(ours, other, start, continues);
    const on = onTo(ours, other, end, continues);

    return {
        units,
        start: start[0] - back,
        end: end[0] + on,
        theirs: other.slice(start[1] - back, end[1] + on),
    };
}

function sharesLines(one: Span, other: Span): boolean {
    const together = other.start < one.end && one.start < other.end;

    return together || (one.start === other.start && one.end === other.end);
}

/**
 * The spans in order, those that share a line made one: a method and a url are one line, and a
 * choice over it answers both. `reread` gives the span of several units kept together.
 */
export function joinedSpans(
    spans: readonly Span[],
    reread: (units: string[]) => Span | undefined,
): Span[] {
    const joined: Span[] = [];

    for (const span of [...spans].sort((one, other) => one.start - other.start)) {
        const last = joined.at(-1);

        if (last === undefined || !sharesLines(last, span)) {
            joined.push(span);
            continue;
        }

        const units = [...last.units, ...span.units];

        joined[joined.length - 1] = reread(units) ?? { ...last, units };
    }

    return joined;
}
