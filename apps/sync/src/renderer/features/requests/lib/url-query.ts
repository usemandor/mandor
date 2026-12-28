import {
    typedRequestLines,
    unchangedEdges,
    type RequestLine,
    type TextMemory,
} from '@mandor/schema';

import { isHiddenLine, withHiddenLines, type ShownLine } from './url-query-hidden.js';

/** A line up to its first `#` and what follows: one within the name of a `{{variable}}` is no `#`. */
const BEFORE_AND_FRAGMENT = /^((?:\{\{[^\s{}]+\}\}|[^#])*)(.*)$/s;

/** A `{{variable}}`, kept, or a `#` on its own. */
const VARIABLE_OR_HASH = /(\{\{[^\s{}]+\}\})|#/g;

/** The fragment belongs to the url: the pairs go before it, never into the last of them. */
function splitFragment(text: string): [before: string, fragment: string] {
    const [, before = '', fragment = ''] = BEFORE_AND_FRAGMENT.exec(text) ?? [];

    return [before, fragment];
}

/** A `#` of a row written bare would start the fragment there: the bar spells it `%23`. */
function inLine(text: string): string {
    return text.replace(VARIABLE_OR_HASH, (_, variable?: string) => variable ?? '%23');
}

/** How the bar spells a row: `key=value`, or the key alone when it was written with no `=`. */
function spellingOf(line: RequestLine): string {
    const key = inLine(line.key);

    return line.bare === true && line.value === '' ? key : `${key}=${inLine(line.value)}`;
}

/**
 * The url a person reads and the query the request carries are one line, not two fields: the
 * pairs that go out hang from the url after its `?` and before its fragment, spelled as they
 * travel. What the window shows is literal — the variables stand as written — because encoding is the sender's to do
 * on its way out, not the reader's.
 *
 * Editing the line from the bar says the pairs it shows and nothing else: a row switched off, or
 * one with neither key nor value, never reaches the line, so it stays in the query where it was,
 * and a row the line still spells keeps what it carries. A pair with no `=` is a row that says so.
 */
export function composeUrlOf(url: string, query: readonly RequestLine[]): string {
    const shown = query.filter((line) => !isHiddenLine(line));

    if (shown.length === 0) {
        return url;
    }

    const [before, fragment] = splitFragment(url);

    return `${before}?${shown.map(spellingOf).join('&')}${fragment}`;
}

/** The pair a bar segment spells, and whether it was written with no `=`. */
function pairOf(segment: string): { bare: boolean; key: string; value: string } {
    const equals = segment.indexOf('=');

    return equals === -1
        ? { bare: true, key: segment, value: '' }
        : { bare: false, key: segment.slice(0, equals), value: segment.slice(equals + 1) };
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
    const [line, fragment] = splitFragment(text);
    const at = line.indexOf('?');
    const typed = at === -1 ? '' : line.slice(at + 1);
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
        url: at === -1 ? text : `${line.slice(0, at)}${fragment}`,
    };
}
