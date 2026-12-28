import type { RequestLine } from '@mandor/schema';
import { emptyPathRow, pathPlaceholdersOf } from '@mandor/vars';

/**
 * The rows of the path table: one per name the url says, in its order, whether the request keeps
 * a row for it yet or not, and after them the rows of names the url lost that still hold a value.
 */
export function shownPathRows(url: string, rows: readonly RequestLine[]): RequestLine[] {
    const names = pathPlaceholdersOf(url);
    const said = new Set(names);

    return [
        ...names.map((name) => rows.find((row) => row.key === name) ?? emptyPathRow(name)),
        ...rows.filter((row) => !said.has(row.key) && row.value !== ''),
    ];
}

/** The table has no switch: a value written there goes out. */
function switchedOn(line: RequestLine, before: RequestLine | undefined): RequestLine {
    return line.value === before?.value ? line : { ...line, enabled: true };
}

/**
 * What the request keeps once its path table was edited: the rows the table holds, a lost name
 * gone as soon as it holds nothing, and behind them the rows the table never showed.
 */
export function writtenPathRows(
    url: string,
    rows: readonly RequestLine[],
    table: readonly RequestLine[],
): RequestLine[] {
    const shown = shownPathRows(url, rows);
    const said = new Set(pathPlaceholdersOf(url));
    const written = table
        .map((line, at) => switchedOn(line, shown[at]))
        .filter((line) => said.has(line.key) || line.value !== '');
    const held = new Set(shown);

    return [...written, ...rows.filter((row) => !held.has(row))];
}

/** The rows with the value of one name written, from wherever it is edited. */
export function withPathValue(
    rows: readonly RequestLine[],
    name: string,
    value: string,
): RequestLine[] {
    const at = rows.findIndex((row) => row.key === name);

    if (at === -1) {
        return [...rows, { ...emptyPathRow(name), value }];
    }

    return rows.map((row, index) => (index === at ? { ...row, enabled: true, value } : row));
}
