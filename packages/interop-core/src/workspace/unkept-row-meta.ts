import { type KeyValueMeta, keyValueMetaSchema } from '@mandor/schema';

import { parsedSchema } from '../format/parsed-schema.js';
import { declaredSchemaOf, schemaOfMeta } from './row-schema.js';
import { isSaidBy } from './unkept-form-fields.js';
import { isParameterHeader } from './unkept-headers.js';
import type { Line, Parts } from './unkept-rows.js';

function metaOf({ meta }: Line): KeyValueMeta {
    return keyValueMetaSchema.safeParse(meta).data ?? {};
}

/** Whether the details of a row promise anything of its value: a box left unticked says nothing. */
function saysOfValue({ type, deprecated, default: fallback, enumValues, min, max }: KeyValueMeta) {
    const texts = [fallback, enumValues, min, max];

    return (
        type !== undefined ||
        deprecated === true ||
        texts.some((each) => each !== undefined && each !== '')
    );
}

/** Whether the details of a row say it is required. */
function asksForIt(row: Line): boolean {
    return metaOf(row).required === true;
}

/** The rows a request may leave out: a path row is required whatever it says. */
function optionalRowsOf({ query, headers, body }: Parts): Line[] {
    return [...query, ...headers, ...body.fields];
}

/**
 * Whether a format with no place for the details of a row loses any. Saying a row is optional is
 * saying nothing: it is read back so.
 */
export function holdsMeta(parts: Parts): boolean {
    const rows = [...optionalRowsOf(parts), ...parts.pathParams];

    return rows.some((row) => saysOfValue(metaOf(row))) || optionalRowsOf(parts).some(asksForIt);
}

export function holdsRequired(parts: Parts): boolean {
    return optionalRowsOf(parts).some(({ required }) => required === true);
}

/** A bound no schema takes: of no type, of a type without bounds, or not a number. */
function isBoundDropped({ type, ...meta }: KeyValueMeta, side: 'min' | 'max'): boolean {
    const bound = meta[side];

    return (
        bound !== undefined &&
        bound !== '' &&
        schemaOfMeta({ type, [side]: bound }) === schemaOfMeta({ type })
    );
}

/** Whether the schema a row is written with says what its details promise. */
function isSaidIn(written: Record<string, unknown>, meta: KeyValueMeta): boolean {
    const promised = parsedSchema(schemaOfMeta(meta)) ?? {};

    return (
        !isBoundDropped(meta, 'min') &&
        !isBoundDropped(meta, 'max') &&
        Object.entries(promised).every(([name, value]) => isSaidBy(written, name, value))
    );
}

/**
 * Whether a document loses details of a table it writes a schema for: rows of one name are one
 * property there, with the schema of the first one that is on.
 */
function isUnsaidInTable(rows: readonly Line[], nameOf: (key: string) => string): boolean {
    return rows.some((row) => {
        const name = nameOf(row.key);
        const first = rows.find((each) => each.enabled && nameOf(each.key) === name) ?? row;
        const written = parsedSchema(declaredSchemaOf({ ...first, meta: metaOf(first) })) ?? {};

        return !isSaidIn(written, metaOf(row)) || (asksForIt(row) && row.required === false);
    });
}

/** A header the document writes no parameter for, or the cookie it splits in many. */
function isHeaderApart(row: Line): boolean {
    return !isParameterHeader(row) || row.key.toLowerCase() === 'cookie';
}

/**
 * Whether an OpenAPI document loses something the details of a row say. Their type, default,
 * values and bounds go in its schema and whether it is required beside it, so most keep all of it.
 * The fields of a body that writes its own schema are judged with the form.
 */
export function holdsUnsaidMeta({
    query,
    headers,
    pathParams,
    body,
    bodySchema,
}: Parts & { bodySchema: string }): boolean {
    const [apart, parameters] = [
        headers.filter(isHeaderApart),
        headers.filter((row) => !isHeaderApart(row)),
    ];
    const tables = [query, pathParams, bodySchema === '' ? body.fields : []];

    return (
        apart.some((row) => saysOfValue(metaOf(row)) || asksForIt(row)) ||
        isUnsaidInTable(parameters, (key) => key.toLowerCase()) ||
        tables.some((rows) => isUnsaidInTable(rows, (key) => key))
    );
}
