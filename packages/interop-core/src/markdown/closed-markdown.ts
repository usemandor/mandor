import { spanOf } from './markdown-edits.js';
import { markdownTreeOf } from './markdown-tree.js';

/** What a text put after this one starts with: read as a heading, nothing was left open before it. */
const WHAT_FOLLOWS = '\n\n# .';

/** The blocks a blank line does not end, each with what ends it. The first that fits is the one. */
const ENDINGS: readonly (readonly [opens: RegExp, ending: string])[] = [
    [/^(`{3,}|~{3,}).*$/su, '$1'],
    [/^<(script|pre|style|textarea)(?![\w-]).*$/isu, '</$1>'],
    [/^<!--.*$/su, '-->'],
    [/^<\?.*$/su, '?>'],
    [/^<!\[CDATA\[.*$/su, ']]>'],
    [/^<!.*$/su, '>'],
];

/**
 * The text with its last block ended, for another to follow. Markdown forgives a block of code or
 * a comment nobody ended by reading it to the end of the text: with more text after it, it would
 * take that too.
 */
export function closedMarkdown(text: string): string {
    const last = markdownTreeOf(`${text}${WHAT_FOLLOWS}`).children.slice(-1);
    const endings = last
        .filter(({ type }) => type !== 'heading')
        .map((node) => text.slice(spanOf(node).start))
        .flatMap((block) =>
            ENDINGS.filter(([opens]) => opens.test(block)).map(([opens, ending]) =>
                block.replace(opens, ending),
            ),
        );

    return [text, ...endings.slice(0, 1)].join('\n');
}
