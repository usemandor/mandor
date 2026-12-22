import type { TextRange } from '../text-range/range-of-pointer.js';

/**
 * A `{{name}}` template, the way an environment variable is written into a text. It is one word:
 * one left open stops at a quote, a backslash or a line break, or it would run on to the `}}` of
 * another string and blind the quotes between them.
 */
const TEMPLATE = /\{\{[^}"\\\n]*\}\}/g;

/**
 * The text with each template standing in for a number of its own width. A template is a value
 * the parser cannot read until it is resolved; masked, the text reads like the one that will be
 * sent, bare or quoted, and every offset of a mark still lands on the text that was written.
 */
export function maskedTemplates(text: string): string {
    return text.replace(TEMPLATE, (template) => '1'.repeat(template.length));
}

/** Where each template of the text stands, from its first brace to past its last. */
export function templateRanges(text: string): TextRange[] {
    return [...text.matchAll(TEMPLATE)].map((match) => ({
        from: match.index,
        to: match.index + match[0].length,
    }));
}
