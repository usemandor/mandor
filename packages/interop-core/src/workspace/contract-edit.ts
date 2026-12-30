import type { KeyValueMeta } from '@mandor/schema';

import { exactJsonText } from '../format/exact-json-text.js';
import { withKeys } from '../format/json-keys-edit.js';
import { parsedSchema } from '../format/parsed-schema.js';
import { schemaOfMeta } from './row-schema.js';
import { type ContractRow, isComposite, SHAPE_KEYS } from './said-meta.js';

/** The two keys that say one bound: a bound typed again is written over both. */
const BOUND_SIDES: readonly (readonly string[])[] = [
    ['minimum', 'exclusiveMinimum'],
    ['maximum', 'exclusiveMaximum'],
];

/**
 * What a row keeps after its type panel went from saying `before` to saying `after`. A row with a
 * schema takes only the words that changed, inside it, and drops what was typed beside it, so it
 * never says a thing twice; one without keeps the details beside it. Whether it is required is
 * written where it already is.
 */
export function contractEditOf(
    row: ContractRow,
    before: KeyValueMeta | undefined,
    after: KeyValueMeta | undefined,
): ContractRow {
    const schema = parsedSchema(row.schema);

    if (schema === undefined) {
        return detailsEditOf(row, before, after);
    }

    return schemaEditOf(row, schema, [before, after]);
}

/** Whether it is required, when the panel turned that; empty while it did not. */
function turned(
    before: KeyValueMeta | undefined,
    after: KeyValueMeta | undefined,
): Pick<ContractRow, 'required'> {
    const asked = after?.required === true;

    return asked === (before?.required === true) ? {} : { required: asked };
}

function detailsEditOf(
    row: ContractRow,
    before: KeyValueMeta | undefined,
    after: KeyValueMeta | undefined,
): ContractRow {
    if (row.required === undefined) {
        return { meta: after };
    }

    return { ...turned(before, after), meta: withoutRequired(after) };
}

/** Empty when the panel changed nothing the row would say otherwise. */
function schemaEditOf(
    row: ContractRow,
    schema: Record<string, unknown>,
    [before, after]: readonly [KeyValueMeta | undefined, KeyValueMeta | undefined],
): ContractRow {
    const beside = row.meta?.required;
    const written = row.schema ?? '';
    const required = turned(before, after);
    const text = editedSchema(written, schema, [promisedBy(before), promisedBy(after)]);

    if (text === written && required.required === undefined) {
        return {};
    }

    if (row.required === undefined && beside !== undefined) {
        return { schema: text, meta: { required: required.required ?? beside } };
    }

    return { ...required, schema: text, meta: undefined };
}

function withoutRequired(meta: KeyValueMeta | undefined): KeyValueMeta | undefined {
    const rest: KeyValueMeta = { ...meta };

    delete rest.required;

    return Object.keys(rest).length === 0 ? undefined : rest;
}

/** The schema keys the words of a panel stand for; only numbers have the bounds it offers. */
function promisedBy(meta: KeyValueMeta | undefined): Record<string, unknown> {
    const numeric = meta?.type === 'integer' || meta?.type === 'number';
    const spoken = numeric ? meta : { ...meta, min: undefined, max: undefined };

    return parsedSchema(schemaOfMeta(spoken)) ?? {};
}

/** The schema with the keys the panel now says otherwise, and nothing else touched. */
function editedSchema(
    text: string,
    schema: Record<string, unknown>,
    [before, after]: readonly [Record<string, unknown>, Record<string, unknown>],
): string {
    const keys = Object.keys({ ...before, ...after });
    const changed = keys.filter((key) => exactJsonText(before[key]) !== exactJsonText(after[key]));

    // A type picked over a reference, a choice or a list is the schema of that type from there on.
    const reshaped = changed.includes('type') && after['type'] !== undefined && isComposite(schema);
    const dropped = reshaped ? [...SHAPE_KEYS, 'default', 'enum'] : [];
    const written = [...dropped, ...changed.flatMap(sideOf)];

    return withKeys(text, Object.fromEntries(written.map((key) => [key, after[key]])));
}

function sideOf(key: string): readonly string[] {
    return BOUND_SIDES.find((side) => side.includes(key)) ?? [key];
}
