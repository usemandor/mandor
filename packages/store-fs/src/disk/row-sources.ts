import { isDeepStrictEqual } from 'node:util';

/** What tells one row of a list from another: its id, or else its name. */
function nameOf(row: unknown): unknown {
    const { id, name, key } = Object(row) as Record<string, unknown>;

    return id ?? name ?? key;
}

/** Where the rows that share each mark stand, the first of them at the end, ready to be taken. */
function placesOf(rows: unknown[], markOf: (row: unknown) => unknown): Map<unknown, number[]> {
    const places = new Map<unknown, number[]>();

    for (const [index, row] of [...rows.entries()].reverse()) {
        const mark = markOf(row);
        const sharing = places.get(mark);

        if (sharing === undefined) {
            places.set(mark, [index]);
        } else {
            sharing.push(index);
        }
    }

    return places;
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

    // Looked up by its mark and not row against row: a list can hold thousands.
    function claimSharing(markOf: (row: unknown) => unknown): void {
        const places = placesOf(old, markOf);

        claim((row) => {
            const mark = markOf(row);
            const sharing = mark === undefined ? [] : (places.get(mark) ?? []);
            let found = sharing.pop();

            while (found !== undefined && !free.has(found)) {
                found = sharing.pop();
            }

            return found;
        });
    }

    claim((row, index) => (isDeepStrictEqual(old[index], row) ? index : undefined));
    claimSharing((row) => JSON.stringify(row));
    claimSharing(nameOf);
    claim((_row, index) => (old.length === wanted.length ? index : undefined));

    return sources;
}
