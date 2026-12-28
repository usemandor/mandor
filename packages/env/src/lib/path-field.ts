import type { RequestLine } from '@mandor/schema';

/** The path of a request, for the field its url is written in. */
export type PathField = {
    /** Its rows: what fills each name the url says. */
    rows: readonly RequestLine[];
    onValueChange: (name: string, value: string) => void;
};

/** The row a send fills a name from: the first one of the name that is on. */
function sentRowOf(rows: readonly RequestLine[], name: string): RequestLine | undefined {
    return rows.find((row) => row.key === name && row.enabled);
}

/** What the row of a name holds, the one that is sent first, or nothing while it has none. */
export function pathValueOf(rows: readonly RequestLine[], name: string): string {
    const row = sentRowOf(rows, name) ?? rows.find((each) => each.key === name);

    return row?.value ?? '';
}

/** How a name of the path stands, in the three states a variable has too. */
export type PathTone = 'resolved' | 'empty' | 'missing';

/**
 * The state of the row the table shows for a name: one it shows with nothing stored yet is empty,
 * and only a row switched off leaves a name with nothing to answer it.
 */
export function pathToneOf(rows: readonly RequestLine[], name: string): PathTone {
    const sent = sentRowOf(rows, name);

    if (sent === undefined && rows.some((row) => row.key === name)) {
        return 'missing';
    }

    return pathValueOf(rows, name) === '' ? 'empty' : 'resolved';
}
