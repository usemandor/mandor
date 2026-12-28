import { diffIndices } from 'node-diff3';

import { commonEnds } from '../text/common-ends.js';
import { LINE_PAIRS_BUDGET, linePairs } from '../text/line-pairs.js';

/** A run of lines that differ: where it starts on each side and how long it is there. */
export type Change = { before: [number, number]; after: [number, number] };

/**
 * The runs where two lists of lines differ, in order. What both share at the ends is set aside
 * first; a middle whose lines repeat past the budget is one run, with no matching.
 */
export function lineDiff(before: readonly string[], after: readonly string[]): Change[] {
    const { head, tail } = commonEnds([before, after]);
    const one = before.slice(head, before.length - tail);
    const other = after.slice(head, after.length - tail);

    if (linePairs(one, other) > LINE_PAIRS_BUDGET) {
        return [{ before: [head, one.length], after: [head, other.length] }];
    }

    return diffIndices(one, other).map(({ buffer1, buffer2 }) => ({
        before: [head + buffer1[0], buffer1[1]],
        after: [head + buffer2[0], buffer2[1]],
    }));
}
