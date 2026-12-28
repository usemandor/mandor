import { type Document, visit } from 'yaml';

import type { FileInput } from '../file/merge-file.js';
import type { MergeConflict } from '../value/merge-conflict.js';
import { mergeNode } from '../value/merge-values.js';
import { isObject } from '../value/plain-object.js';
import { readable } from '../yaml/merge-yaml.js';

/** The place, among the merged values, of something nobody has answered yet. */
export class Unanswered {
    constructor(readonly conflict: MergeConflict) {}
}

/**
 * The values ours has, the merged ones with an `Unanswered` where there is a question, and the
 * questions: the same ones the merge of the file asks, so it is not read twice.
 */
export type HeldMerge = {
    current: Record<string, unknown>;
    template: unknown;
    conflicts: MergeConflict[];
};

/** An alias shows one value in several places, so writing it is not writing one place. */
function hasAlias(document: Document): boolean {
    let found = false;

    visit(document, {
        Alias: () => {
            found = true;

            return visit.BREAK;
        },
    });

    return found;
}

/**
 * The merge of the values of a file, once, leaving each question as a gap to fill. Nothing when
 * the values cannot stand for the text that would be written.
 */
export function heldMerge({ base, ours, theirs }: FileInput): HeldMerge | undefined {
    // A side that is not there has no values: the question is over the file as a whole.
    if (ours === null || theirs === null) {
        return undefined;
    }

    const [was, mine, other] = [base ?? '', ours, theirs].map(readable);

    if (was === undefined || mine === undefined || other === undefined) {
        return undefined;
    }

    if (!isObject(mine.value) || hasAlias(mine.document)) {
        return undefined;
    }

    const merged = mergeNode({
        base: was.value,
        ours: mine.value,
        theirs: other.value,
        path: [],
        decide: (conflict) => ({ hold: new Unanswered(conflict) }),
    });

    return { current: mine.value, template: merged.value, conflicts: merged.conflicts };
}
