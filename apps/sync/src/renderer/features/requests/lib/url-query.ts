import {
    typedRequestLines,
    unchangedEdges,
    type RequestLine,
    type TextMemory,
} from '@mandor/schema';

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

/** The place in the query of a row of the edited middle, when the line had one. */
function placeOf(edited: readonly Shown[], place: number | undefined): number | undefined {
    return place === undefined ? undefined : edited[place]?.at;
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
 * What the bar never shows (`isHiddenLine`) comes back where it was. `memory` is handed to the
 * next call, so a row the line left out and writes back is the one it was.
 */
export function splitUrlOf(
    text: string,
    previous: readonly RequestLine[],
    memory?: TextMemory,
): { memory: TextMemory; query: RequestLine[]; url: string } {
    const at = text.indexOf('?');
    const typed = at === -1 ? '' : text.slice(at + 1);
    const shown = shownLines(previous);
    const spellings = shown.map(({ spelling }) => spelling);
    const { head, middle, tail } = unchangedEdges(typed, spellings, '&');
    const tailFrom = shown.length - tail;
    const edited = shown.slice(head, tailFrom);
    const read = middle
        .split('&')
        .map(pairOf)
        .filter(({ key, value }) => key !== '' || value !== '');
    const written = typedRequestLines(
        read,
        edited.map(({ line }) => line),
        memory,
    );
    const kept: ShownLine[] = [
        ...shown.slice(0, head),
        ...written.lines.map((line, n) => ({ at: placeOf(edited, written.places[n]), line })),
        ...shown.slice(tailFrom),
    ];

    return {
        memory: written.memory,
        query: withHiddenLines(previous, kept),
        url: at === -1 ? text : text.slice(0, at),
    };
}
