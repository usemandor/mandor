/**
 * A text without the line breaks it ends with: what is copied from a terminal or a file carries
 * the one that closed it, and a value of one line is not meant to. A loop and not a pattern
 * anchored at the end, which would walk a long run of breaks once per break.
 */
export function withoutTrailingBreaks(text: string): string {
    let end = text.length;

    while (text[end - 1] === '\n' || text[end - 1] === '\r') {
        end -= 1;
    }

    return text.slice(0, end);
}
