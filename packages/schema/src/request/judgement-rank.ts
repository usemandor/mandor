/** How an answer stood against one example: it keeps it, nobody can say, or how much differs. */
export type Judgement = 'kept' | 'unchecked' | number;

/** Both before any count of differences. */
const RANKS = { kept: -2, unchecked: -1 };

/**
 * The order in which the examples an answer competes for speak for it, lowest first and the
 * first of a tie: one it keeps, one nobody could judge, the one it differs least from.
 */
export function judgementRank(judgement: Judgement): number {
    return typeof judgement === 'number' ? judgement : RANKS[judgement];
}
