import type { RequestLine, SendableBase } from '@mandor/schema';
import { emptyPathRow, pathPlaceholderSpotsOf } from '@mandor/vars';

/** A path row the url stopped naming, and the segment its name stood in. */
export type SetAsidePathRow = { row: RequestLine; segment: number };

/** What a tab keeps of the rows that left its url, to give them back. */
export type PathRowsAside = { current: readonly SetAsidePathRow[] };

/** A name the url says, and the segment it stands in. */
type Named = { name: string; segment: number };

function namedIn(url: string): Named[] {
    return pathPlaceholderSpotsOf(url).map(({ name, from }) => ({
        name,
        segment: url.slice(0, from).split('/').length,
    }));
}

/** Whether a row says something a person would miss. */
function holdsSomething(row: RequestLine): boolean {
    return row.value !== '' || (row.description ?? '') !== '';
}

/** The row set aside for a name, or else the one that stood where the name stands now. */
function takeBack(aside: PathRowsAside, { name, segment }: Named): RequestLine | undefined {
    const found =
        aside.current.find((held) => held.row.key === name) ??
        aside.current.find((held) => held.segment === segment);

    if (found === undefined) {
        return undefined;
    }

    aside.current = aside.current.filter((held) => held !== found);

    return { ...found.row, key: name };
}

/** The rows without those of the names the url stopped saying; the ones worth it are set aside. */
function withoutGone(
    rows: readonly RequestLine[],
    before: readonly Named[],
    after: readonly Named[],
    aside: PathRowsAside,
): RequestLine[] {
    const said = new Set(after.map(({ name }) => name));
    const gone = new Map(
        before.filter(({ name }) => !said.has(name)).map(({ name, segment }) => [name, segment]),
    );

    for (const [name, segment] of gone) {
        const row = rows.find((each) => each.key === name);

        if (row !== undefined && holdsSomething(row)) {
            const others = aside.current.filter((held) => held.row.key !== name);

            aside.current = [...others, { row, segment }];
        }
    }

    return rows.filter((row) => !gone.has(row.key));
}

function withNamed(
    rows: readonly RequestLine[],
    named: readonly Named[],
    aside: PathRowsAside,
): RequestLine[] {
    const result = [...rows];

    for (const each of named) {
        if (!result.some((row) => row.key === each.name)) {
            result.push(takeBack(aside, each) ?? emptyPathRow(each.name));
        }
    }

    return result;
}

function sameRows(one: readonly RequestLine[], other: readonly RequestLine[]): boolean {
    return one.length === other.length && one.every((row, at) => row === other[at]);
}

/**
 * What a change to the url also changes in the path rows. A name the url starts to say gets a
 * row, and one it stops saying loses its own: kept aside when it held something, so it comes back
 * with the name, or goes to the name written in its place, which is how a rename keeps its value.
 */
export function withPathRows<C extends Partial<SendableBase>>(
    request: SendableBase,
    changes: C,
    aside: PathRowsAside = { current: [] },
): C {
    if (changes.url === undefined) {
        return changes;
    }

    const rows = changes.pathParams ?? request.pathParams;
    const named = namedIn(changes.url);
    const next = withNamed(withoutGone(rows, namedIn(request.url), named, aside), named, aside);

    return sameRows(next, rows) ? changes : { ...changes, pathParams: next };
}
