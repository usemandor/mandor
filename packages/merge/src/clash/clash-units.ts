import type { ClashChunk, TextChunk } from '../text/compose-text.js';
import { offeringBoth } from '../text/json-chunks.js';
import { textChunks } from '../text/text-chunks.js';
import type { MergeConflict } from '../value/merge-conflict.js';
import { clashesInHeader } from './header-reach.js';

/** A question of the merge as it is answered. */
export type Question = {
    conflict: MergeConflict;
    /** Only for a clash inside a text: the stretches of that text, and which clash this is. */
    text?: { chunks: readonly TextChunk[]; clash: number } | undefined;
};

/**
 * One thing a person answers: a question of the merge, or one of the clashes of a text, which is
 * one question to the merge and several to whoever reads it line by line.
 */
export type ClashUnit = Question & {
    id: string;
    /** The two sides can be kept, one after the other. */
    both: boolean;
    /** What the unit asks, as written: it asks something else once any of this is another. */
    asks: string;
};

function wholeUnit(conflict: MergeConflict): ClashUnit {
    const { id, shape, base, ours, theirs } = conflict;

    return {
        id,
        conflict,
        both: conflict.pair !== undefined,
        asks: JSON.stringify([shape, base, ours, theirs]),
    };
}

/**
 * The clashes of one text a person is asked about one by one. Each is found by reading the text
 * with it answered, so many of them in a long text take seconds: past it the text is one question.
 */
const MAX_CLASHES = 500;

function clashesOf(chunks: readonly TextChunk[]): ClashChunk[] {
    return chunks.flatMap((chunk) => ('ours' in chunk ? [chunk] : []));
}

function unitsOfConflict(conflict: MergeConflict): ClashUnit[] {
    const { texts } = conflict;

    if (texts === undefined) {
        return [wholeUnit(conflict)];
    }

    const chunks = textChunks(texts.base, texts.ours, texts.theirs);

    if (chunks === undefined || clashesOf(chunks).length > MAX_CLASHES) {
        return [wholeUnit(conflict)];
    }

    // A text with no path is a whole document, which may start with a header.
    const header = conflict.path.length === 0 ? clashesInHeader(chunks) : new Set<number>();

    const offered = offeringBoth(chunks);

    return clashesOf(offered).map((chunk, clash) => ({
        id: `${conflict.id}#${String(clash)}`,
        conflict,
        text: { chunks: offered, clash },
        both: !header.has(clash) && chunk.json?.both !== false,
        asks: JSON.stringify([clash, chunk.ours, chunk.theirs]),
    }));
}

export function unitsOf(conflicts: readonly MergeConflict[]): ClashUnit[] {
    return conflicts.flatMap(unitsOfConflict);
}

/** The units of a file with something to ask. */
export type SomeUnits = readonly [ClashUnit, ...ClashUnit[]];

export function someUnitsOf(conflicts: readonly MergeConflict[]): SomeUnits | undefined {
    const [first, ...rest] = unitsOf(conflicts);

    return first === undefined ? undefined : [first, ...rest];
}
