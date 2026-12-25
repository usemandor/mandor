/**
 * The longest run of indentation, quote marks and list markers a line may open with. Each level of
 * a list or a quote costs the parser a pass over what it holds, and a few thousand of them run out
 * of stack. No doc a person writes nests near this deep.
 */
const MAX_LEADING_RUN = 128;

const LEADING = /^[ \t>*+-]*/;

/**
 * Whether a text is past `maxLength` or nests too deep to be drawn as markdown at once. Past a
 * size the parser and the tree take seconds, and a doc comes down from an origin like any file.
 * Such a text is shown as it is written, never parsed: what it says stays readable, and the
 * window keeps answering.
 */
export function isTooHeavyToDraw(text: string, maxLength: number): boolean {
    if (text.length > maxLength) {
        return true;
    }

    return text.split('\n').some((line) => (LEADING.exec(line)?.[0].length ?? 0) > MAX_LEADING_RUN);
}
