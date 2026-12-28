import { diff3Merge } from 'node-diff3';

import { commonEnds } from './common-ends.js';
import { type TextChunk, trimmed } from './compose-text.js';
import { asJson } from './json-chunks.js';
import { isCleanJson } from './json-text.js';
import { LINE_PAIRS_BUDGET, linePairs } from './line-pairs.js';

/**
 * Lines, not words: the library splits a string on whitespace unless it is given arrays. The
 * repo is `eol=lf`, so `\n` is the one separator. The empty text has no lines, which is what
 * lets a file that did not exist be merged as «nothing».
 */
function linesOf(text: string): string[] {
    return text === '' ? [] : text.split('\n');
}

/**
 * The merge of two sides whose edits do not reach each other: ours up to where it stopped
 * editing, theirs from there. Nothing is matched, so a long text of repeated lines costs nothing.
 */
function editsApart(base: string[], ours: string[], theirs: string[]): string[] | undefined {
    const [one, other] = [ours, theirs].map((side) => {
        const { head, tail } = commonEnds([base, side]);

        return { side, start: head, end: base.length - tail };
    }) as [Region, Region];
    const [first, second] = one.start <= other.start ? [one, other] : [other, one];

    if (first.end >= second.start) {
        return undefined;
    }

    const cut = first.end + first.side.length - base.length;

    return [...first.side.slice(0, cut), ...second.side.slice(first.end)];
}

/** Where a side stopped being the base, in lines of the base. */
type Region = { side: string[]; start: number; end: number };

function lineChunks(base: string, ours: string, theirs: string): TextChunk[] | undefined {
    const [was, mine, other] = [linesOf(base), linesOf(ours), linesOf(theirs)] as const;
    const apart = editsApart(was, mine, other);

    if (apart !== undefined) {
        return [{ lines: apart }];
    }

    const { head, tail } = commonEnds([was, mine, other]);
    const [a, o, b] = [mine, was, other].map((lines) => lines.slice(head, lines.length - tail)) as [
        string[],
        string[],
        string[],
    ];

    if (linePairs(o, a, b) > LINE_PAIRS_BUDGET) {
        return undefined;
    }

    const middle = diff3Merge(a, o, b).flatMap((chunk) =>
        chunk.conflict === undefined
            ? [{ lines: chunk.ok }]
            : trimmed(chunk.conflict.a, chunk.conflict.b),
    );

    return [{ lines: mine.slice(0, head) }, ...middle, { lines: mine.slice(mine.length - tail) }];
}

/**
 * A text merged by lines, as the stretches it is made of. Nothing when what differs repeats so
 * much that matching it would hold the process: then the text is one question as a whole. Two
 * sides that are JSON are held to it: what the lines make has to be JSON too.
 */
export function textChunks(base: string, ours: string, theirs: string): TextChunk[] | undefined {
    const chunks = lineChunks(base, ours, theirs);

    if (chunks === undefined || !isCleanJson(ours) || !isCleanJson(theirs)) {
        return chunks;
    }

    return asJson(chunks, trimmed(linesOf(ours), linesOf(theirs)));
}
