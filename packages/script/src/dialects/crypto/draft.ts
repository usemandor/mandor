import type { ScriptEdit, ScriptRange } from '../dialect.js';
import type { Found } from '../held-groups.js';
import { rewritten } from '../rewritten.js';

/** The uses of a script while its crypto is written: theirs are the edits so far. */
export type Draft = { source: string; founds: Found[] };

/** The use being written: the one whose edits grow. */
export type WrittenUse = Found & { edits: readonly ScriptEdit[] };

/** The script, or a stretch of it, with every edit that falls inside. */
export function textOf({ founds, source }: Draft, range: ScriptRange): string {
    const written = founds.flatMap(({ edits }) => edits ?? []);
    const inside = written.filter(({ from, to }) => from >= range.from && to <= range.to);

    return rewritten(source, inside, range);
}

/** The uses of a group go to another: they are converted together or not at all. */
function joined(draft: Draft, use: Found, group: number | undefined): void {
    const old = use.group;

    for (const each of draft.founds) {
        if (each === use || (old !== undefined && each.group === old)) {
            each.group = group;
        }
    }
}

/** An edit, and the stretch of the source its text takes along to where it goes. */
export type Replacement = ScriptEdit & { carried?: ScriptRange | undefined };

function isWithin({ from, to }: ScriptRange, stretch: ScriptRange): boolean {
    return from >= stretch.from && to <= stretch.to;
}

/** Whether a use with no match is written over, its text going nowhere else. */
function isErased(use: Found, replacement: Replacement): boolean {
    const { carried } = replacement;

    return (
        use.edits === undefined &&
        isWithin(use, replacement) &&
        (carried === undefined || !isWithin(use, carried))
    );
}

/** What a use has left once a replacement takes something of it; nothing when it takes none. */
function leftOf(use: Found, replacement: Replacement): readonly ScriptEdit[] | undefined {
    if (isErased(use, replacement)) {
        return [];
    }

    const { edits = [] } = use;
    const kept = edits.filter((edit) => !isWithin(edit, replacement));

    return kept.length < edits.length ? kept : undefined;
}

/**
 * Writes over a stretch, as an edit of `into`. What other uses wrote in it goes: the text already
 * has it, or has no need of it. A use with no match whose text is gone leaves nothing to
 * translate. Either goes on with `into`, converted with it.
 */
export function replace(draft: Draft, into: WrittenUse, replacement: Replacement): void {
    const { from, text, to } = replacement;

    for (const use of draft.founds) {
        const left = leftOf(use, replacement);

        if (left !== undefined) {
            use.edits = left;
            use.translatable = true;
            joined(draft, use, into.group);
        }
    }

    into.edits = [...into.edits, { from, to, text }];
}
