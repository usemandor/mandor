import { isDeepStrictEqual } from 'node:util';

/** What tells one row of a list from another: its id, or else its name. */
function nameOf(row: unknown): unknown {
    const { id, name, key } = Object(row) as Record<string, unknown>;

    return id ?? name ?? key;
}

/**
 * For each row a list is asked to have, the position of the old row it is written over: first one
 * that says the same, so a row that moved takes its notes along; then one of its name; and, when
 * no row was added or taken out, the one that stands where it does. No old row is used twice.
 */
export function rowSources(old: unknown[], wanted: unknown[]): (number | undefined)[] {
    const free = new Set(old.keys());
    const sources = wanted.map((): number | undefined => undefined);

    function claim(pick: (row: unknown, index: number) => number | undefined): void {
        for (const [index, row] of wanted.entries()) {
            const found = sources[index] === undefined ? pick(row, index) : undefined;

            if (found !== undefined && free.delete(found)) {
                sources[index] = found;
            }
        }
    }

    function firstFree(matches: (row: unknown) => boolean): number | undefined {
        for (const index of free) {
            if (matches(old[index])) {
                return index;
            }
        }

        return undefined;
    }

    claim((row, index) => (isDeepStrictEqual(old[index], row) ? index : undefined));
    claim((row) => firstFree((candidate) => isDeepStrictEqual(candidate, row)));
    claim((row) => {
        const name = nameOf(row);

        return firstFree((candidate) => name !== undefined && nameOf(candidate) === name);
    });
    claim((_row, index) => (old.length === wanted.length ? index : undefined));

    return sources;
}
