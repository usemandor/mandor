import type { ForeignUse, ScriptEdit, ScriptRange } from './dialect.js';

/** A use with what writes it. Those of a same group are converted together. */
export type Found = ForeignUse & {
    edits: readonly ScriptEdit[] | undefined;
    group: number | undefined;
    /** Whether it is where a kept value arises. */
    source: boolean;
};

/**
 * A group with a use that has no match is left whole: were its source converted, that use would
 * read nothing without a word. The source stays marked with it, and the rest is not a use.
 */
export function settled(found: readonly Found[]): Found[] {
    const broken = new Set(
        found.filter(({ edits }) => edits === undefined).map((use) => use.group),
    );

    broken.delete(undefined);

    return found.flatMap((use) => {
        if (!broken.has(use.group)) {
            return [use];
        }

        if (use.source) {
            return [{ ...use, edits: undefined, translatable: false }];
        }

        return use.edits === undefined ? [use] : [];
    });
}

function overlaps(use: Found, range: ScriptRange): boolean {
    return use.from <= range.to && use.to >= range.from;
}

/** The uses that touch `range`, with those that go with them. */
export function touching(found: readonly Found[], range: ScriptRange): Found[] {
    const groups = new Set(found.filter((use) => overlaps(use, range)).map(({ group }) => group));

    groups.delete(undefined);

    return found.filter((use) => overlaps(use, range) || groups.has(use.group));
}
