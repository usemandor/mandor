/**
 * A line of the header editor. The identity is the line's, not the header's: it is handed out
 * when the line appears and it survives the name being retyped, so the field the caret sits in
 * is the same element before and after the keystroke.
 */
export type HeaderRow = {
    id: string;
    name: string;
    value: string;
};

/**
 * The names claimed by more than one line. A record keeps one value per name, so the second line
 * to claim a name is a line whose value will not be saved: the editor says so where it happens
 * instead of letting the row disappear on the next read.
 */
export function repeatedNames(rows: readonly HeaderRow[]): ReadonlySet<string> {
    const seen = new Set<string>();
    const repeated = new Set<string>();

    for (const row of rows) {
        if (row.name !== '' && seen.has(row.name)) {
            repeated.add(row.name);
        }

        seen.add(row.name);
    }

    return repeated;
}
