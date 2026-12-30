import { branchesAtTheTop, DEPTH_OF_PIECE, kindOf, type Piece, PIECES } from './pattern-pieces.js';

/** The most lookaheads read apart: each one may walk the whole text again. */
const MOST = 10;

/** A letter, a digit or a sign written as itself or escaped: it matches one way, in one place. */
const FIXED = /^(?:[^\\^$.|?*+()[\]{}]|\\[^\w])$/;

/** One question a lookahead asks: what it writes inside, and the pattern that answers it alone. */
type Asked = { inside: string; negated: boolean; part: string };

/** What the lookaheads a pattern opens with ask, and the pattern without them. */
export type Leading = { asked: Asked[]; rest: string };

/** A lookahead that is repeated is asked more than once, a repeated letter matches in many ways. */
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

/** The first piece past the `^` and the fixed letters written after it. */
function pastFixed(pieces: readonly string[], kinds: readonly Piece[]): number {
    let at = 1;

    while (FIXED.test(pieces[at] ?? '') && !REPEATS.has(kinds[at + 1])) {
        at += 1;
    }

    return at;
}

/**
 * Whether the parts of a pattern say together what it says whole: a bar outside every group gives
 * a branch no lookahead speaks for, and a backreference may read what another part captured.
 */
function comesApart(pattern: string, kinds: readonly Piece[]): boolean {
    return pattern.startsWith('^') && !branchesAtTheTop(kinds) && !kinds.includes('backreference');
}

/** Whether the `(?:` after the `^` closes right before the `$` that ends the pattern. */
function spansWhole(pieces: readonly string[], kinds: readonly Piece[]): boolean {
    const last = pieces.length - 1;

    return (
        pieces[0] === '^' &&
        pieces[1] === '(?:' &&
        pieces[last] === '$' &&
        closingOf(kinds, 1) === last - 1
    );
}

/** What a whole group writes, without the `^` and the `$` it may write of its own. */
function insideOf(pieces: readonly string[]): string {
    const inner = pieces.slice(2, -2);
    const from = Number(inner[0] === '^');
    const to = inner.length - Number(inner.at(-1) === '$');

    return inner.slice(from, to).join('');
}

/**
 * `^(?:X)$` as `^X$`, which is the same text matched when the group is all there is between the
 * two, is asked once and X has no bar of its own: the lookaheads X opens with are then the ones
 * the pattern opens with. Generators of schemas write patterns wrapped so.
 */
function unwrapped(pattern: string): string {
    const pieces = [...pattern.matchAll(PIECES)].map(([piece]) => piece);
    const kinds = pieces.map(kindOf);

    if (!spansWhole(pieces, kinds) || branchesAtTheTop(kinds.slice(2, -2))) {
        return pattern;
    }

    return unwrapped(`^${insideOf(pieces)}$`);
}

/**
 * The lookaheads written after the `^` a pattern starts with, fixed letters between or not. Each is
 * asked once, at one place, and never again: nothing after it goes back into it. So the pattern
 * matches when each part matches on its own, or does not, for a lookahead that refuses. A group
 * that wraps the whole pattern is read through; with no lookahead the pattern stays as written.
 */
export function leadingLookaheads(pattern: string): Leading {
    const read = unwrapped(pattern);
    const found = [...read.matchAll(PIECES)];
    const pieces = found.map(([piece]) => piece);
    const kinds = pieces.map(kindOf);
    const starts = found.map(({ index }) => index);
    const asked: Asked[] = [];
    let at = pastFixed(pieces, kinds);
    let end = comesApart(read, kinds) ? endAskedOnce(kinds, at) : -1;
    const prefix = read.slice(0, starts[at]);

    while (end !== -1 && asked.length < MOST) {
        const inside = read.slice(starts[at], starts[end]).slice('(?='.length);

        asked.push({ inside, negated: pieces[at] === '(?!', part: `${prefix}(?:${inside})` });
        at = end + 1;
        end = endAskedOnce(kinds, at);
    }

    if (asked.length === 0) {
        return { asked, rest: pattern };
    }

    return { asked, rest: `${prefix}${read.slice(starts[at] ?? read.length)}` };
}
