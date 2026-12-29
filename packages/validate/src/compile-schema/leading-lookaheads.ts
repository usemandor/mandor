import { DEPTH_OF_PIECE, kindOf, type Piece, PIECES } from './pattern-pieces.js';

/** The most lookaheads read apart: each one may walk the whole text again. */
const MOST = 10;

/** What the lookaheads a pattern opens with ask, and the pattern without them. */
export type Leading = { inside: string[]; rest: string };

/** A lookahead that is repeated is asked more than once. */
const REPEATS: ReadonlySet<Piece | undefined> = new Set(['many', 'optional']);

/** Where the group opened at `from` closes; `-1` when it never does. */
function closingOf(kinds: readonly Piece[], from: number): number {
    let depth = 0;

    return kinds.findIndex((kind, at) => {
        if (at < from) {
            return false;
        }

        depth += DEPTH_OF_PIECE[kind] ?? 0;

        return depth === 0;
    });
}

/** Where the lookahead at `at` closes when it is asked once; `-1` when none is such there. */
function endAskedOnce(kinds: readonly Piece[], at: number): number {
    if (kinds[at] !== 'lookahead') {
        return -1;
    }

    const end = closingOf(kinds, at);

    return REPEATS.has(kinds[end + 1]) ? -1 : end;
}

/**
 * The lookaheads written right after the `^` a pattern starts with. Each is asked once, at the start
 * of the text, and never again: nothing after it goes back into it.
 */
export function leadingLookaheads(pattern: string): Leading {
    const pieces = [...pattern.matchAll(PIECES)];
    const kinds = pieces.map(([piece]) => kindOf(piece));
    const starts = pieces.map(({ index }) => index);
    const inside: string[] = [];
    let at = 1;
    let end = pattern.startsWith('^') ? endAskedOnce(kinds, at) : -1;

    while (end !== -1 && inside.length < MOST) {
        inside.push(pattern.slice(starts[at], starts[end]).slice('(?='.length));
        at = end + 1;
        end = endAskedOnce(kinds, at);
    }

    if (inside.length === 0) {
        return { inside, rest: pattern };
    }

    return { inside, rest: `^${pattern.slice(starts[at] ?? pattern.length)}` };
}
