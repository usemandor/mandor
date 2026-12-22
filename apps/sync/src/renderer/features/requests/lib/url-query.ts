import { matchedRequestLines, unchangedEdges, type RequestLine } from '@mandor/schema';

import { isHiddenLine, withHiddenLines, type ShownLine } from './url-query-hidden.js';

/** How the bar spells a row: `key=value`, or the key alone when the value is empty. */
function spellingOf(line: RequestLine): string {
    return line.value === '' ? line.key : `${line.key}=${line.value}`;
}

/**
 * The url a person reads and the query the request carries are one line, not two fields: the
 * pairs that go out hang from the url after its `?`, spelled as they travel. What the window
 * shows is literal — the variables stand as written — because encoding is the sender's to do
 * on its way out, not the reader's.
 *
 * Editing the line from the bar says the pairs it shows and nothing else: a row switched off, or
 * one with neither key nor value, never reaches the line, so it stays in the query where it was,
 * and a row the line still spells keeps what it carries. A pair with no `=` keeps its value empty.
 */
export function composeUrlOf(url: string, query: readonly RequestLine[]): string {
    const shown = query.filter((line) => !isHiddenLine(line));

    if (shown.length === 0) {
        return url;
    }

    return `${url}?${shown.map(spellingOf).join('&')}`;
}

/** The pair a bar segment spells: no `=` keeps the value empty. */
function pairOf(segment: string): { key: string; value: string } {
    const equals = segment.indexOf('=');

    return equals === -1
        ? { key: segment, value: '' }
        : { key: segment.slice(0, equals), value: segment.slice(equals + 1) };
}

type Shown = { at: number; line: RequestLine; spelling: string };

/** A row of the edited middle, tagged with the place and the row it had; one that went has neither. */
type Edited = RequestLine & { at?: number | undefined; was?: RequestLine | undefined };

/** The row a pair of the edited middle ended up as, with the place the row had before, if it had one. */
function shownOf(row: Edited): ShownLine {
    const { at, was, ...rest } = row;

    if (at === undefined || was === undefined) {
        return { at: undefined, line: row };
    }

    return { at, line: rest.key === was.key && rest.value === was.value ? was : rest };
}

/** The row as it stood before the edit: a row the bar let go is offered again as it was. */
function standingOf(row: Edited): RequestLine {
    return row.was ?? row;
}

/** The rows the bar shows, each with its place in the query and how it is spelled. */
function shownLines(previous: readonly RequestLine[]): Shown[] {
    return previous.flatMap((line, at) =>
        isHiddenLine(line) ? [] : [{ at, line, spelling: spellingOf(line) }],
    );
}

/**
 * The url and its pairs, split apart from the line the bar holds. The pairs that still say what
 * they said at the start and the end of the query are the rows they were; only what lies
 * between is read again, and takes the row it was where it can, or one the bar let go before.
 * What the bar never shows (`isHiddenLine`) comes back where it was. The rows the line
 * leaves out are `gone`, to be handed to the next call so a row written back is the one it was.
 */
export function splitUrlOf(
    text: string,
    previous: readonly RequestLine[],
    gone: readonly RequestLine[] = [],
): { gone: RequestLine[]; query: RequestLine[]; url: string } {
    const at = text.indexOf('?');
    const typed = at === -1 ? '' : text.slice(at + 1);
    const shown = shownLines(previous);
    const spellings = shown.map(({ spelling }) => spelling);
    const { head, middle, tail } = unchangedEdges(typed, spellings, '&');
    const tailFrom = shown.length - tail;
    const edited = shown
        .slice(head, tailFrom)
        .map(({ at: place, line }) => ({ ...line, at: place, was: line }));
    const read = middle
        .split('&')
        .map(pairOf)
        .filter(({ key, value }) => key !== '' || value !== '');
    const matched = matchedRequestLines<Edited>(read, edited, gone);
    const kept: ShownLine[] = [
        ...shown.slice(0, head),
        ...matched.lines.map(shownOf),
        ...shown.slice(tailFrom),
    ];

    return {
        gone: matched.gone.map(standingOf),
        query: withHiddenLines(previous, kept),
        url: at === -1 ? text : text.slice(0, at),
    };
}
