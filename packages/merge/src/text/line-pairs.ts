/**
 * Pairs of equal lines a match may walk. The match grows faster than the pairs: a JSON body of a
 * few thousand lines, all `{`, `},` and the same keys, held the process for minutes. A text of
 * lines that do not repeat stays far below.
 */
export const LINE_PAIRS_BUDGET = 1_000_000;

/** How many pairs of equal lines each list of `others` makes with `base`. */
export function linePairs(base: readonly string[], ...others: (readonly string[])[]): number {
    const counts = new Map<string, number>();

    for (const line of base) {
        counts.set(line, (counts.get(line) ?? 0) + 1);
    }

    return others.flat().reduce((pairs, line) => pairs + (counts.get(line) ?? 0), 0);
}
