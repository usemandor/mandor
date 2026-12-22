import { matchedRequestLines, type SpelledLine } from './matched-request-lines.js';
import type { RequestLine } from './request-line.js';

/** The rows a change is read against: the ones in the place it was made, and the ones already gone. */
type RowsBefore<T extends RequestLine> = { gone: readonly T[]; standing: readonly T[] };

/** The pair somebody is writing: the row its last letter left, and the rows before its first one. */
type TypedPair<T extends RequestLine> = { before: RowsBefore<T>; last: RequestLine | T };

/** What a text of pairs remembers from one change of it to the next. */
export type TextMemory<T extends RequestLine = RequestLine> = {
    /**
     * The rows to offer again: the ones the text let go, and the ones whose new key left a
     * contract behind, so writing the old name back finds it.
     */
    gone: readonly T[];
    /** The pair being written, while no other one is touched. */
    typing?: TypedPair<T> | undefined;
};

/** Whether the row that stands now is the one the last letter left, or another hand changed it. */
type IsLast<T extends RequestLine> = (last: RequestLine | T, now: T) => boolean;

type TypedLines<T extends RequestLine> = {
    lines: (RequestLine | T)[];
    memory: TextMemory<T>;
    /** The place each line had among the rows that stood; nothing for one brought back, or new. */
    places: (number | undefined)[];
};

/** The rows to read a change against, and the place each of the standing ones has now. */
type Base<T extends RequestLine> = { before: RowsBefore<T>; places: readonly number[] };

/**
 * The rows as they were before the pair being written: the row its last letter left gives its
 * place back to the ones it was made from. When more than that pair changed, its name is taken
 * as said, so a row renamed and then moved is offered under the name it was moved with.
 */
function baseOf<T extends RequestLine>(
    standing: readonly T[],
    { gone, typing }: TextMemory<T>,
    isLast: IsLast<T>,
    isOnePair: boolean,
): Base<T> {
    const at = typing === undefined ? -1 : standing.findIndex((row) => isLast(typing.last, row));
    const now = standing[at];

    if (typing === undefined || now === undefined) {
        return { before: { gone, standing }, places: [...standing.keys()] };
    }

    const { before } = typing;
    const isOffered =
        isOnePair || [...before.standing, ...before.gone].some((row) => row.key === now.key);

    return {
        before: {
            gone: isOffered ? before.gone : [now, ...before.gone],
            standing: standing.toSpliced(at, 1, ...before.standing),
        },
        places: standing.flatMap((_, place) =>
            place === at ? before.standing.map(() => at) : [place],
        ),
    };
}

/**
 * The rows a list of pairs is while somebody writes it, by the rules of `matchedRequestLines`. A
 * pair is written letter by letter, and what it says halfway is nobody's word: `pag` is not a
 * new name for `page`, and `page` on the way to `page_size` does not bring `page` back. So while
 * the changes stay in one pair, each one is read against the rows there were before the first of
 * them, and the pair ends up as if it had been pasted whole.
 *
 * `standing` are the rows in the place of the change, `memory` what the last change answered. A
 * row another hand changed since is not the one that was being written, and starts anew.
 */
export function typedRequestLines<T extends RequestLine>(
    spelled: readonly SpelledLine[],
    standing: readonly T[],
    memory: TextMemory<T> = { gone: [] },
    isLast: IsLast<T> = Object.is,
): TypedLines<T> {
    if (spelled.length === 0 && standing.length === 0) {
        return { lines: [], memory, places: [] };
    }

    const isOnePair = spelled.length === 1 && standing.length === 1;
    const { before, places } = baseOf(standing, memory, isLast, isOnePair);
    const matched = matchedRequestLines(spelled, before.standing, before.gone);
    const [last] = matched.lines;

    return {
        lines: matched.lines,
        memory: {
            gone: matched.gone,
            typing: spelled.length === 1 && last !== undefined ? { before, last } : undefined,
        },
        places: isOnePair
            ? [0]
            : matched.places.map((place) => (place === undefined ? undefined : places[place])),
    };
}
