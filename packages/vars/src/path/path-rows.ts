import { pathPlaceholdersOf } from './path-placeholders.js';

/** The row a name of the path starts with: on, with nothing in it. */
export function emptyPathRow(key: string): { enabled: boolean; key: string; value: string } {
    return { enabled: true, key, value: '' };
}

/** The rows with an empty one for each `:name` of the url that has none. No row is taken away. */
export function withRowsOfPath<Row extends { key: string }>(url: string, rows: readonly Row[]) {
    const missing = pathPlaceholdersOf(url).filter((name) => !rows.some((row) => row.key === name));

    return [...rows, ...missing.map(emptyPathRow)];
}
