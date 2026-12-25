import type { ImportRow } from '@mandor/ipc';

/** A stretch of the list of the dialog: the broken ones, one format, or what is still unread. */
export type DocumentGroup =
    | { kind: 'format'; format: string; ids: string[] }
    | { kind: 'reading'; ids: string[] }
    | { kind: 'unreadable'; ids: string[] };

/** Inside a format, what holds requests comes before what holds values. */
const HOLDS_ORDER: Readonly<Record<NonNullable<ImportRow['holds']>, number>> = {
    collection: 0,
    workspace: 0,
    environment: 1,
    globals: 2,
};

function orderOf({ holds }: ImportRow): number {
    return holds === null ? 0 : HOLDS_ORDER[holds];
}

function idsOf(rows: readonly ImportRow[]): string[] {
    return rows.map(({ id }) => id);
}

function formatGroups(ready: readonly ImportRow[], formats: readonly string[]): DocumentGroup[] {
    const found = Map.groupBy(ready, (row) => row.format ?? '');
    const named = new Set([...formats, ...found.keys()]);

    return [...named].flatMap((format) => {
        const rows = found.get(format);

        if (rows === undefined) {
            return [];
        }

        const sorted = rows.toSorted((first, second) => orderOf(first) - orderOf(second));

        return [{ kind: 'format' as const, format, ids: idsOf(sorted) }];
    });
}

/**
 * The documents the dialog lists, in groups: what cannot be read first, then one group per format
 * in the order of the app, and what is still being read at the end, where it joins the format it
 * turns out to be. The broken ones wait for the reading to end, so the list is not pushed down
 * under whoever is looking at it.
 */
export function documentGroups(
    rows: readonly ImportRow[],
    formats: readonly string[],
): DocumentGroup[] {
    const reading = rows.filter((row) => row.state === 'reading');
    const unreadable = rows.filter((row) => row.state === 'unreadable');
    const ready = rows.filter((row) => row.state === 'ready');
    const broken: DocumentGroup[] = [{ kind: 'unreadable', ids: idsOf(unreadable) }];
    const unread: DocumentGroup[] = [{ kind: 'reading', ids: idsOf(reading) }];

    return [
        ...(reading.length === 0 && unreadable.length > 0 ? broken : []),
        ...formatGroups(ready, formats),
        ...(reading.length > 0 ? unread : []),
    ];
}
