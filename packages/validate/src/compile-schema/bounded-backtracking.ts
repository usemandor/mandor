import { kindOf, type Piece, PIECES } from './pattern-pieces.js';

/** The most ways the rest of a pattern may multiply what its widest repetition tries. */
const MAX_WAYS = 128;

/** The most characters a way may take again, by the repetitions written with a number. */
const MAX_REDONE = 1_000;

/** What one piece gives the engine to try: how many ways, and the characters each takes again. */
type Choice = { ways: number; redone: number };

/** A `*` or a `+` has no number; `{2}`, `{2,}` and `{2,5}` say how often. */
const BRACES = /^\{(\d+)(,?)(\d*)/;

function twoWays(): Choice {
    return { ways: 2, redone: 0 };
}

function repeated(quantifier: string): Choice {
    const braces = BRACES.exec(quantifier);

    if (braces === null) {
        return { ways: Infinity, redone: 0 };
    }

    const [, least, comma, most] = braces;
    const redone = Number(least);

    if (comma === '') {
        return { ways: 1, redone };
    }

    return { ways: most === '' ? Infinity : Number(most) - redone + 1, redone };
}

const CHOICE_OF_PIECE: Partial<Record<Piece, (piece: string) => Choice>> = {
    bar: twoWays,
    many: repeated,
    optional: twoWays,
};

const DEPTH_OF_PIECE: Partial<Record<Piece, number>> = { close: -1, lookahead: 1, open: 1 };

/** A bar outside every group: each of its branches starts wherever it likes. */
function branchesAtTheTop(kinds: readonly Piece[]): boolean {
    let depth = 0;

    return kinds.some((kind) => {
        depth += DEPTH_OF_PIECE[kind] ?? 0;

        return kind === 'bar' && depth === 0;
    });
}

/** Whether the widest repetition, which the text may make as long as it is, has little beside it. */
function littleBesideTheWidest(choices: readonly Choice[]): boolean {
    const ways = choices.map((choice) => choice.ways);
    const [, ...others] = ways.sort((one, other) => Number(other > one) - Number(one > other));
    const redone = choices.reduce((sum, choice) => sum + choice.redone, 0);

    return others.reduce((all, each) => all * each, 1) <= MAX_WAYS && redone <= MAX_REDONE;
}

/**
 * Whether the backtracking engine gives up on any text in time proportional to it: the pattern
 * starts at the start, repeats without end once at most, and offers few other ways to try. A
 * repetition of what repeats is for the caller to rule out: this one reads no groups.
 */
export function backtracksLittle(pattern: string): boolean {
    const pieces = [...pattern.matchAll(PIECES)].map(([piece]) => ({ piece, kind: kindOf(piece) }));
    const choices = pieces.flatMap(({ piece, kind }) => CHOICE_OF_PIECE[kind]?.(piece) ?? []);

    return (
        pattern.startsWith('^') &&
        !branchesAtTheTop(pieces.map(({ kind }) => kind)) &&
        littleBesideTheWidest(choices)
    );
}
