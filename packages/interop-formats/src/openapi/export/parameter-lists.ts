import {
    type Hoisted,
    type InteropParameter,
    type InteropParameterPlace,
    parsedSchema,
} from '@mandor/interop-core';

import { readSchema } from './example-value.js';

/** A parameter a document says as a list: its schema, the values its rows send and how. */
export type ParameterList = {
    schema: Record<string, unknown>;
    values: string[];
    explode: boolean;
};

/** Rows of one name: at least the one that names them. */
export type Rows = readonly [InteropParameter, ...InteropParameter[]];

/** The name two rows of a place are one by, where it is not the one written. */
const SAME_NAME: Readonly<Partial<Record<InteropParameterPlace, (name: string) => string>>> = {
    header: (name) => name.toLowerCase(),
};

/** The places whose rows of one name a document says as a list. */
const LISTED: ReadonlySet<InteropParameterPlace> = new Set(['query', 'header']);

/**
 * The rows of one name in one place, which a document says as one parameter. Of those, the ones
 * that are sent; all of them when none is, an optional somebody documented.
 */
export function sameNamed(parameters: readonly InteropParameter[]): Rows[] {
    const groups = new Map<string, Rows>();

    for (const each of parameters) {
        const name = SAME_NAME[each.in]?.(each.name) ?? each.name;
        const key = JSON.stringify([each.in, name]);

        const rows = groups.get(key);

        groups.set(key, rows === undefined ? [each] : [...rows, each]);
    }

    return [...groups.values()].map((rows) => {
        const [first, ...others] = rows.filter(({ enabled }) => enabled !== false);

        return first === undefined ? rows : [first, ...others];
    });
}

/**
 * The list the rows of a query or a header send: several of one name, each an item, or the one
 * whose schema is an array, which the app sends as written, its items joined by commas.
 */
export function listOfRows(
    rows: readonly InteropParameter[],
    hoisted: Hoisted,
): ParameterList | undefined {
    const [first] = rows;

    if (first === undefined || !LISTED.has(first.in)) {
        return undefined;
    }

    const written = parsedSchema(first.schema);
    const promised = readSchema(first.schema, hoisted);
    const isArray = [promised?.['type']].flat().includes('array');

    if (rows.length > 1) {
        const schema = isArray && written !== undefined ? written : arrayOf(written ?? {});

        return { schema, values: rows.map(({ value }) => value), explode: true };
    }

    return isArray && written !== undefined ? ofOneRow(first, written) : undefined;
}

function ofOneRow(
    { value, explode }: InteropParameter,
    schema: Record<string, unknown>,
): ParameterList {
    const repeats = explode === true && !value.includes(',');
    const values = repeats ? [value] : value.split(',');

    return { schema, values: value === '' ? [] : values, explode: repeats };
}

/** A list of what each row promises, its definitions kept where its references look for them. */
function arrayOf({ $defs, ...items }: Record<string, unknown>): Record<string, unknown> {
    return { type: 'array', items, ...($defs === undefined ? {} : { $defs }) };
}
