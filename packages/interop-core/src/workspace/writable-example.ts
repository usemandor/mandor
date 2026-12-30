import { isRecord } from '../ir/is-record.js';

import { schemaExample, withSchemaExamples } from './schema-example.js';
import { allows, composed, holdsVariable, isTooDeep, type Walk } from './variable-schema.js';

/** The keywords about what a text holds, which one with a `{{name}}` in it may break. */
const ON_TEXT = ['const', 'enum', 'format', 'pattern'] as const;

/**
 * The example a document may show of a body or an answer: each field that keeps a variable told
 * by the example of its schema, where it brings one; nothing when what is left breaks the schema,
 * which would make the document say something false.
 */
export function writableExample(
    value: unknown,
    schema: Record<string, unknown> | undefined,
): unknown {
    if (schema === undefined) {
        return value;
    }

    const shown = withSchemaExamples(value, schema);

    return takes(shown, schema, { root: schema, depth: 0 }) ? shown : undefined;
}

/**
 * The same of a parameter or a header, which writes none where its schema already shows an example
 * of what varies.
 */
export function writableArgument(
    value: unknown,
    schema: Record<string, unknown> | undefined,
): unknown {
    const told =
        schema !== undefined &&
        holdsVariable(value) &&
        (schemaExample(value, schema) !== undefined || withSchemaExamples(value, schema) !== value);

    return told ? undefined : writableExample(value, schema);
}

/** Whether the document is left with no example at all of this value, its schema's neither. */
export function isExampleLost(
    value: unknown,
    schema: Record<string, unknown> | undefined,
): boolean {
    return (
        schema !== undefined &&
        writableExample(value, schema) === undefined &&
        schemaExample(value, schema) === undefined
    );
}

/** Whether the schema takes what the value holds, as far as its variables are concerned. */
function takes(value: unknown, schema: unknown, walk: Walk): boolean {
    if (!holdsVariable(value)) {
        return true;
    }

    if (!isRecord(schema)) {
        return schema !== false;
    }

    if (isTooDeep(walk)) {
        return false;
    }

    const deeper = { ...walk, depth: walk.depth + 1 };

    return composed(value, schema, deeper, takes) && takesOwn(value, schema, deeper);
}

/** What the schema asks itself, by the shape of the value. */
function takesOwn(value: unknown, schema: Record<string, unknown>, walk: Walk): boolean {
    if (typeof value === 'string') {
        return (
            allows(schema, 'string') &&
            ON_TEXT.every((word) => schema[word] === undefined) &&
            fitsLength(value, schema)
        );
    }

    if (Array.isArray(value)) {
        return allows(schema, 'array') && value.every((item) => takes(item, schema['items'], walk));
    }

    const properties = isRecord(schema['properties']) ? schema['properties'] : {};

    return (
        allows(schema, 'object') &&
        Object.entries(value as object).every(([key, item]) =>
            takes(item, properties[key] ?? schema['additionalProperties'], walk),
        )
    );
}

/** A `{{name}}` is shown as written, so a length is of that text, counted in code points. */
function fitsLength(text: string, { minLength, maxLength }: Record<string, unknown>): boolean {
    const length = text.match(/./gsu)?.length ?? 0;
    const short = typeof minLength === 'number' && length < minLength;
    const long = typeof maxLength === 'number' && length > maxLength;

    return !short && !long;
}
