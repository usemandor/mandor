import { KEY_VALUE_TYPES } from '@mandor/schema';
import { z } from 'zod';

import { exactJsonOf } from '../format/exact-json.js';
import { parsedSchema } from '../format/parsed-schema.js';
import { declaredSchemaOf } from './row-schema.js';
import type { Line, Parts } from './unkept-rows.js';
import { writableExample } from './writable-example.js';

/** What of a request the document shows as an example, each beside the schema it answers to. */
type Shown = Parts & { bodySchema: string; examples: readonly { body: string; schema: string }[] };

/** The details of a row that say which values it takes. */
const metaSchema = z
    .object({
        type: z.enum(KEY_VALUE_TYPES).optional(),
        enumValues: z.string().optional(),
    })
    .optional()
    .catch(undefined);

/**
 * Whether an example keeps a variable nobody resolved where its schema takes no such text: the
 * document writes none, and whoever exports is told.
 */
export function holdsUnwrittenExample(held: Shown): boolean {
    const { query, headers, pathParams, body, bodySchema, examples } = held;
    const bodySaid = parsedSchema(bodySchema);
    const fields = bodySaid === undefined ? body.fields.filter(({ enabled }) => enabled) : [];

    return (
        [...query, ...headers, ...pathParams, ...fields].some(breaksOwn) ||
        breaks(bodyValueOf(body), bodySaid) ||
        examples.some(({ body: text, schema }) => breaks(shownValueOf(text), parsedSchema(schema)))
    );
}

/** A row of a list sends an item for each comma. */
function breaksOwn({ value, schema, meta }: Line): boolean {
    const said = parsedSchema(declaredSchemaOf({ schema, meta: metaSchema.parse(meta) }));
    const isList = [said?.['type']].flat().includes('array');

    return breaks(isList ? value.split(',') : value, said);
}

/** A form sends the fields that are on, each under its name; any other body, its text. */
function bodyValueOf({ content, fields }: Parts['body']): unknown {
    if (fields.length === 0) {
        return shownValueOf(content);
    }

    return Object.fromEntries(
        fields.filter(({ enabled }) => enabled).map(({ key, value }) => [key, value]),
    );
}

function shownValueOf(text: string): unknown {
    return exactJsonOf(text) ?? text;
}

function breaks(value: unknown, schema: Record<string, unknown> | undefined): boolean {
    return writableExample(value, schema) === undefined;
}
