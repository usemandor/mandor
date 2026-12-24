import type { Heading } from 'mdast';

import { type Edit, spanOf, wordsSpanOf } from './markdown-edits.js';

const DEEPEST_HEADING = 6;

/** The end of a line inside a heading, with the marks of a quote or the indent of a list that open the next. */
const LINE_BREAK = /[ \t]*\\?(?:\r\n?|\n)[ \t>]*/gu;

/** Words that end as the marks that close a heading do, and would be read as them. */
const ENDS_AS_CLOSED = /(?:^|[ \t])#+$/u;

/** A heading one level down; the deepest one stays where it is. */
export function lowered(heading: Heading, text: string): Edit[] {
    const { start } = spanOf(heading);

    if (heading.depth === DEEPEST_HEADING) {
        return [];
    }

    if (text[start] === '#') {
        return [{ start, end: start, text: '#' }];
    }

    return underlined(heading, text);
}

/**
 * One underlined with `=` or `-` becomes one with `#`: only two levels have a line. Its words may
 * take several lines, and with `#` they have one.
 */
function underlined(heading: Heading, text: string): Edit[] {
    const { start, end } = spanOf(heading);
    const words = wordsSpanOf(heading);
    const said = text.slice(words.start, words.end);

    return [
        { start, end: start, text: `${'#'.repeat(heading.depth + 1)} ` },
        ...[...said.matchAll(LINE_BREAK)].map(({ 0: broken, index }) => ({
            start: words.start + index,
            end: words.start + index + broken.length,
            text: ' ',
        })),
        { start: words.end, end, text: ENDS_AS_CLOSED.test(said) ? ' #' : '' },
    ];
}
