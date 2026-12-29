import { freeName } from '@mandor/schema';

import { isObject, ownValue } from '../value/plain-object.js';
import type { Row } from './row-identity.js';

/** The second of two rows kept, given the names its list already has. */
type Second = (row: Row, taken: string[]) => Row;

function asWritten(row: Row): Row {
    return row;
}

/**
 * An example is told apart by its name, so the second one takes a free one. A call to a shared
 * response has no name to change.
 */
function renamed(row: Row, taken: string[]): Row {
    if (ownValue(row, '$ref') !== undefined) {
        return row;
    }

    const name = freeName(String(ownValue(row, 'name')), taken);

    taken.push(name);

    return { ...row, name };
}

/**
 * The lists where two rows may say the same key, by the key that holds them: headers, query,
 * the params of a connection, the fields of a form and the examples.
 * A variable and a path param are one per name, so their lists are not here.
 */
const REPEATABLE = new Map<string, Second>([
    ['headers', asWritten],
    ['query', asWritten],
    ['params', asWritten],
    ['fields', asWritten],
    ['examples', renamed],
]);

/** The names the two sides of a list use, so a new one takes none of them. */
export function namesOf(...lists: readonly (readonly Row[])[]): string[] {
    return lists.flat().map((row) => String(ownValue(row, 'name')));
}

/**
 * The two rows that answer a question when both sides are kept, ours first. Nothing where the
 * list keeps one row per name, or where a side removed the row.
 */
export function rowPair(
    list: string,
    ours: unknown,
    theirs: unknown,
    taken: string[],
): readonly [Row, Row] | undefined {
    const second = REPEATABLE.get(list);

    if (second === undefined || !isObject(ours) || !isObject(theirs)) {
        return undefined;
    }

    return [ours, second(theirs, taken)];
}
