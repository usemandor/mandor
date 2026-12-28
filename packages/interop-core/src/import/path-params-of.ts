import type { RequestLine } from '@mandor/schema';

import { readableColonPath } from './readable-path-names.js';

/**
 * One path parameter a document declares: its name and the value it keeps apart, and what it
 * says of itself when the format has a place for it: a note, and whether it is switched off.
 */
export type PathParamRow = {
    name: string;
    value: string;
    description?: string | undefined;
    disabled?: boolean | undefined;
};

function lineOf(row: PathParamRow): RequestLine {
    return {
        key: row.name,
        value: row.value,
        enabled: row.disabled !== true,
        ...(row.description === undefined || row.description === ''
            ? {}
            : { description: row.description }),
    };
}

/**
 * The path parameters Insomnia and Bruno keep apart from the url, which writes them `:name` as
 * Mandor does, as the rows of a request. One with no name is no row.
 */
export function pathParamsOf(rows: readonly PathParamRow[]): RequestLine[] {
    return rows.filter((row) => row.name !== '').map(lineOf);
}

/**
 * Those rows beside their url, a segment a row is named after whole made one Mandor reads, in the
 * url and in the row at once.
 */
export function readablePathParams(
    url: string,
    rows: readonly PathParamRow[],
): { url: string; pathParams: RequestLine[] } {
    const readable = readableColonPath(
        url,
        rows.map(({ name }) => name),
    );

    return {
        url: readable.url,
        pathParams: pathParamsOf(rows.map((row) => ({ ...row, name: readable.named(row.name) }))),
    };
}
