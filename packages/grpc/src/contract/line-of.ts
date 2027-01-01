/** The line, counted from 1, where a piece of text first appears. */
export function lineOf(text: string, piece: string | undefined): number | undefined {
    const at = piece === undefined ? -1 : text.indexOf(piece);

    return at === -1 ? undefined : text.slice(0, at).split('\n').length;
}
