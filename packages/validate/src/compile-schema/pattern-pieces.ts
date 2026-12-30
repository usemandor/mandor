/**
 * The pieces of a pattern, one at a time: an escape, a whole class, the opening of a group, a
 * closing, a bar, a quantifier with its lazy mark, or one character. The classes come whole so
 * that what is written inside one says nothing about groups.
 */
export const PIECES =
    /\\k<|\\[1-9]|\\[^]|\[(?:\\[^]|[^\]\\])*\]|\(\?[=!]|\((?:\?(?:<[=!]|<[^>]*>|:))?|\)|\||\{\d+(?:,\d*)?\}\??|[*+]\??|\?\??|[^]/g;

export type Piece =
    'backreference' | 'lookahead' | 'open' | 'close' | 'bar' | 'many' | 'optional' | 'atom';

/** How a piece moves the depth of the groups around what follows it. */
export const DEPTH_OF_PIECE: Partial<Record<Piece, number>> = { close: -1, lookahead: 1, open: 1 };

/** The first kind whose test the piece passes; anything else is one atom. */
const KIND_OF_PIECE: readonly [RegExp, Piece][] = [
    [/^\\(?:k<|[1-9])/, 'backreference'],
    [/^\(\?[=!]/, 'lookahead'],
    [/^\(/, 'open'],
    [/^\)$/, 'close'],
    [/^\|$/, 'bar'],
    [/^(?:[*+]|\{\d)/, 'many'],
    [/^\?/, 'optional'],
];

export function kindOf(piece: string): Piece {
    return KIND_OF_PIECE.find(([test]) => test.test(piece))?.[1] ?? 'atom';
}

/** A bar outside every group: each of its branches starts wherever it likes. */
export function branchesAtTheTop(kinds: readonly Piece[]): boolean {
    let depth = 0;

    return kinds.some((kind) => {
        depth += DEPTH_OF_PIECE[kind] ?? 0;

        return kind === 'bar' && depth === 0;
    });
}
