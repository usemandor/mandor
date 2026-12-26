import { type Document, visit } from 'yaml';

/** Spaces, tabs and line breaks alone. */
const NOTHING_VISIBLE = /^[ \t\n\r]*$/u;

export function isBlankText(value: unknown): value is string {
    return typeof value === 'string' && NOTHING_VISIBLE.test(value);
}

/**
 * Puts every text with nothing visible in double quotes. Block style, which the library picks for
 * a text of several lines and a node keeps once it has it, gives its own spaces to the indent:
 * read back, the text is shorter or empty. Quoted, each character is written out.
 */
export function quoteBlankTexts(document: Document): void {
    visit(document, {
        Scalar: (_key, scalar) => {
            if (isBlankText(scalar.value)) {
                scalar.type = 'QUOTE_DOUBLE';
            }
        },
    });
}
