import type { KeyValueLine } from '@mandor/env';
import type { RequestExample, ResponseCookie, ResponseHeader } from '@mandor/schema';

/** What an example declares of its answer, as a table of pairs shows it. */
export type ExpectedPair = [name: string, value: string];

export function expectedHeadersOf(example: RequestExample): readonly ExpectedPair[] {
    return (example.headers ?? []).map(({ name, value }) => [name, value]);
}

export function expectedCookiesOf(example: RequestExample): readonly ExpectedPair[] {
    return (example.cookies ?? []).map((cookie) => [cookie.name, cookie.value]);
}

/** The first spare row that fits, which no other pair can take afterwards. */
function taken(
    spare: Set<ResponseHeader>,
    fits: (row: ResponseHeader) => boolean,
): ResponseHeader | undefined {
    const found = [...spare].find(fits);

    if (found !== undefined) {
        spare.delete(found);
    }

    return found;
}

/**
 * The row each pair stands for, with what it already says of itself, none taken twice: the one of
 * its name and value, else the next of its name. A name being typed over matches neither, so with
 * as many rows as before it takes the one still free in its place.
 */
function headersOf(
    pairs: readonly ExpectedPair[],
    kept: readonly ResponseHeader[],
): ResponseHeader[] {
    const spare = new Set(kept);
    const exact = pairs.map(([name, value]) =>
        taken(spare, (row) => row.name === name && row.value === value),
    );
    const named = pairs.map(([name], at) => exact[at] ?? taken(spare, (row) => row.name === name));
    const inPlace = pairs.length === kept.length;

    return pairs.map(([name, value], at) => {
        const placed = inPlace ? (named[at] ?? taken(spare, (row) => row === kept[at])) : named[at];

        return { ...placed, name, value };
    });
}

/** The example declaring these headers; with none, it says nothing of them. */
export function withExpectedHeaders(
    example: RequestExample,
    pairs: readonly ExpectedPair[],
): RequestExample {
    const next: RequestExample = { ...example, headers: headersOf(pairs, example.headers ?? []) };

    if (pairs.length === 0) {
        delete next.headers;
    }

    return next;
}

function fewerRows(
    name: string,
    pairs: readonly ExpectedPair[],
    kept: readonly ResponseCookie[],
): boolean {
    return (
        pairs.filter((pair) => pair[0] === name).length <
        kept.filter((cookie) => cookie.name === name).length
    );
}

/**
 * The stored cookie each row stands for, none taken twice: the next of its name, in the order
 * they are kept. With rows of a name gone, a row first takes the one holding its value.
 */
function cookiesOf(
    pairs: readonly ExpectedPair[],
    kept: readonly ResponseCookie[],
): ResponseCookie[] {
    const spare = [...kept];

    return pairs.map(([name, value]) => {
        const exact = fewerRows(name, pairs, kept)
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
    pairs: readonly ExpectedPair[],
): RequestExample {
    const next: RequestExample = { ...example, cookies: cookiesOf(pairs, example.cookies ?? []) };

    if (pairs.length === 0) {
        delete next.cookies;
    }

    return next;
}

export function linesOfPairs(pairs: readonly ExpectedPair[]): KeyValueLine[] {
    return pairs.map(([name, value], at) => ({
        disabled: false,
        id: String(at),
        name,
        value,
    }));
}

/** A line with no name yet declares nothing: it stays on the table and out of the example. */
export function pairsOfLines(lines: readonly KeyValueLine[]): ExpectedPair[] {
    return lines.filter((line) => line.name.trim() !== '').map((line) => [line.name, line.value]);
}

export function samePairs(left: readonly ExpectedPair[], right: readonly ExpectedPair[]): boolean {
    return (
        left.length === right.length &&
        left.every(([name, value], at) => right[at]?.[0] === name && right[at][1] === value)
    );
}
