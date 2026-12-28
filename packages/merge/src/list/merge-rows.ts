import { NO_DECISION, settleConflict } from '../choice/settle-conflict.js';
import {
    conflictOf,
    type MergeConflict,
    type MergeInput,
    type MergeResult,
    type MergeStep,
} from '../value/merge-conflict.js';
import { keptRows } from '../value/kept-rows.js';
import { leadingFirst, mergeOrderedSet } from './merge-ordered-set.js';
import { alignedRows, keyedRows, type IdentifiedRows } from './row-identity.js';
import { namesOf, rowPair } from './row-pair.js';

/**
 * A row merges field by field, so two sides that touched different fields both get in. One
 * field both changed makes the whole row the question: the user picks a row, not half of one.
 * The fields are merged without answers for that reason: the only question is about the row.
 */
function mergeRow(input: MergeInput, merge: MergeStep, taken: string[]): MergeResult {
    const merged = merge({ ...input, decide: NO_DECISION });

    if (merged.conflicts.length === 0) {
        return merged;
    }

    const list = input.path.at(-2) ?? '';
    const pair = rowPair(list, input.ours, input.theirs, taken);

    return settleConflict({ ...conflictOf('row', input), pair }, input.decide);
}

/**
 * Lists of objects the file keeps as one row per item: headers, query, form fields, variables.
 * Rows are matched by identity, by value and then in order, never by position. The order is ours unless only
 * theirs moved rows; a row the other side added goes after the neighbour it had, or first.
 */
export function mergeRows(
    rows: IdentifiedRows,
    context: MergeInput,
    merge: MergeStep,
): MergeResult {
    const base = keyedRows(rows.base, rows.field);
    const ours = alignedRows(rows.ours, rows.field, base);
    // Theirs may also be a row ours added, so it is looked for among those too.
    const theirs = alignedRows(rows.theirs, rows.field, new Map([...ours, ...base]));
    // Every key of both sides stays: a row one side removed and the other edited is a question.
    const [lead, other] = leadingFirst([...base.keys()], [...ours.keys()], [...theirs.keys()]);
    const order = mergeOrderedSet([], lead, other);
    const value: unknown[] = [];
    const conflicts: MergeConflict[] = [];
    const taken = namesOf(rows.ours, rows.theirs);

    for (const key of order) {
        const input = {
            base: base.get(key),
            ours: ours.get(key),
            theirs: theirs.get(key),
            path: [...context.path, key],
            decide: context.decide,
        };
        const merged = mergeRow(input, merge, taken);

        conflicts.push(...merged.conflicts);

        for (const row of keptRows(merged.value)) {
            value.push(row);
        }
    }

    return { value, conflicts };
}
