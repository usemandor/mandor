import { KEY_VALUE_TYPES } from '@mandor/schema';
import { z } from 'zod';

import { exactJsonOf } from '../format/exact-json.js';
import { parsedSchema } from '../format/parsed-schema.js';
import { modelNodes } from '../json-schema/model-nodes.js';
import { openedBy } from '../json-schema/opened-schema.js';
import { declaredSchemaOf } from './row-schema.js';
import type { ModelSchemas } from './unkept-form-fields.js';
import type { Line, Parts } from './unkept-rows.js';
import { isExampleLost } from './writable-example.js';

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

/** A stored schema as the export reads it, the models it calls within reach. */
type Read = (text: string | undefined) => Record<string, unknown> | undefined;

function readerOf(models: ModelSchemas): Read {
    const named = [...models].map(([name, schema]) => ({ name, schema }));
    const opened = openedBy(modelNodes(named));

    return (text) => {
        const schema = parsedSchema(text);

        return schema === undefined ? undefined : opened(schema);
    };
}

/**
 * Whether the document is left with no example of something that keeps a variable nobody resolved,
 * where its schema takes no such text and brings no example of its own: whoever exports is told.
 */
export function holdsUnwrittenExample(held: Shown, models: ModelSchemas): boolean {
    const { query, headers, pathParams, body, bodySchema, examples } = held;
    const read = readerOf(models);
    const bodySaid = read(bodySchema);
    const fields = bodySaid === undefined ? body.fields.filter(({ enabled }) => enabled) : [];

    return (
        [...query, ...headers, ...pathParams, ...fields].some((line) => breaksOwn(line, read)) ||
        isExampleLost(bodyValueOf(body), bodySaid) ||
        examples.some(({ body: text, schema }) => isExampleLost(shownValueOf(text), read(schema)))
    );
}

/** A row of a list sends an item for each comma. */
function breaksOwn({ value, schema, meta }: Line, read: Read): boolean {
    const said = read(declaredSchemaOf({ schema, meta: metaSchema.parse(meta) }));
    const isList = [said?.['type']].flat().includes('array');

    return isExampleLost(isList ? value.split(',') : value, said);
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
