import { parseTree, type Node, type ParseError } from 'jsonc-parser';

import { excerptOf } from './node-excerpt.js';
import { textNodeAt } from './range-of-pointer.js';

/** What a JSON Pointer names in a text: the line it starts on, and the value it holds. */
export type PointerPlace = {
    /** The value as compact JSON, cut short: it is read on one line, never edited. */
    excerpt: string;
    /** The line the value starts on, counted from 1 as an editor counts it. */
    line: number;
};

/** Longer than any line a list shows: what is past it is never seen. */
const EXCERPT_LIMIT = 200;

/** Where each line of the text starts, in order. */
function lineStartsOf(text: string): number[] {
    const starts = [0];

    for (let at = text.indexOf('\n'); at !== -1; at = text.indexOf('\n', at + 1)) {
        starts.push(at + 1);
    }

    return starts;
}

/** The line an offset is on, counted from 1: found by halves, however many lines there are. */
function lineOf(starts: readonly number[], offset: number): number {
    let from = 0;
    let to = starts.length;

    while (to - from > 1) {
        const half = (from + to) >> 1;

        if (Number(starts[half]) <= offset) {
            from = half;
        } else {
            to = half;
        }
    }

    return from + 1;
}

/**
 * Reads a JSONC text once and answers, for each JSON Pointer asked, where it lands and what it
 * holds there. A text the parser cannot read has no places, and a pointer that leaves the text
 * lands nowhere.
 */
export function placesIn(text: string): (pointer: string) => PointerPlace | undefined {
    const errors: ParseError[] = [];
    const root = parseTree(text, errors, { allowTrailingComma: true });

    if (root === undefined || errors.length > 0) {
        return () => undefined;
    }

    const starts = lineStartsOf(text);
    // Rules broken in many members of one object all ask for that same object.
    const excerpts = new Map<Node, string>();

    function excerptFor(node: Node): string {
        const excerpt = excerpts.get(node) ?? excerptOf(node, EXCERPT_LIMIT);

        excerpts.set(node, excerpt);

        return excerpt;
    }

    return (pointer) => {
        const node = textNodeAt(root, pointer);

        if (node === undefined) {
            return undefined;
        }

        return {
            excerpt: excerptFor(node),
            line: lineOf(starts, node.offset),
        };
    };
}
