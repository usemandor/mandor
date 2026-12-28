import type { KeyValueLine } from '@mandor/env';
import type { RequestExample, ResponseCookie, ResponseHeader } from '@mandor/schema';

/** One row of what an example declares: a header with what it says of itself, or a cookie. */
export type ExpectedRow = Pick<ResponseHeader, 'description' | 'name' | 'schema' | 'value'>;

export function expectedHeadersOf(example: RequestExample): readonly ExpectedRow[] {
    return example.headers ?? [];
}

export function expectedCookiesOf(example: RequestExample): readonly ExpectedRow[] {
    return (example.cookies ?? []).map(({ name, value }) => ({ name, value }));
}

/** A row as it is kept: what it does not say is left out. */
function rowOf({ description = '', name, schema = '', value }: ExpectedRow): ExpectedRow {
    return {
        name,
        value,
        ...(description !== '' && { description }),
        ...(schema !== '' && { schema }),
    };
}

/** The example declaring these headers; with none, it says nothing of them. */
export function withExpectedHeaders(
    example: RequestExample,
    rows: readonly ExpectedRow[],
): RequestExample {
    const next: RequestExample = { ...example, headers: rows.map(rowOf) };

    if (rows.length === 0) {
        delete next.headers;
    }

    return next;
}

function fewerRows(
    name: string,
    rows: readonly ExpectedRow[],
    kept: readonly ResponseCookie[],
): boolean {
    return (
        rows.filter((row) => row.name === name).length <
        kept.filter((cookie) => cookie.name === name).length
    );
}

/**
 * The stored cookie each row stands for, none taken twice: the next of its name, in the order
 * they are kept. With rows of a name gone, a row first takes the one holding its value.
 */
function cookiesOf(
    rows: readonly ExpectedRow[],
    kept: readonly ResponseCookie[],
): ResponseCookie[] {
    const spare = [...kept];

    return rows.map(({ name, value }) => {
        const exact = fewerRows(name, rows, kept)
            ? spare.findIndex((cookie) => cookie.name === name && cookie.value === value)
            : -1;
        const at = exact === -1 ? spare.findIndex((cookie) => cookie.name === name) : exact;
        const known = at === -1 ? undefined : spare.splice(at, 1)[0];

        return { httpOnly: false, secure: false, ...known, name, value };
    });
}

/** The example declaring these cookies, each with the attributes it already had under its name. */
export function withExpectedCookies(
    example: RequestExample,
    rows: readonly ExpectedRow[],
): RequestExample {
    const next: RequestExample = { ...example, cookies: cookiesOf(rows, example.cookies ?? []) };

    if (rows.length === 0) {
        delete next.cookies;
    }

    return next;
}

export function linesOfRows(rows: readonly ExpectedRow[]): KeyValueLine[] {
    return rows.map((row, at) => ({ ...rowOf(row), disabled: false, id: String(at) }));
}

/** A line with no name yet declares nothing: it stays on the table and out of the example. */
export function rowsOfLines(lines: readonly KeyValueLine[]): ExpectedRow[] {
    return lines.filter((line) => line.name.trim() !== '').map(rowOf);
}

function sameRow(left: ExpectedRow, right: ExpectedRow | undefined): boolean {
    return (
        left.name === right?.name &&
        left.value === right.value &&
        (left.description ?? '') === (right.description ?? '') &&
        (left.schema ?? '') === (right.schema ?? '')
    );
}

export function sameRows(left: readonly ExpectedRow[], right: readonly ExpectedRow[]): boolean {
    return left.length === right.length && left.every((row, at) => sameRow(row, right[at]));
}
