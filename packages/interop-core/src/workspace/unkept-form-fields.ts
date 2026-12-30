import { type KeyValueMeta, keyValueMetaSchema } from '@mandor/schema';

import { exactJsonText } from '../format/exact-json-text.js';
import { parsedSchema } from '../format/parsed-schema.js';
import { asRecord } from '../json-schema/node-access.js';
import { declaredSchemaOf } from './row-schema.js';
import type { Line } from './unkept-rows.js';

/** The models of the workspace by name, each with its schema as written. */
export type ModelSchemas = ReadonlyMap<string, string>;

/** The schema of the body, or the model it calls by name, a chain of them followed. */
function bodyShapeOf(
    schema: string,
    models: ModelSchemas,
    seen: ReadonlySet<string> = new Set(),
): Record<string, unknown> {
    const shape = parsedSchema(schema) ?? {};
    const name = String(shape['$ref']);
    const model = seen.has(name) ? undefined : models.get(name);

    if (model === undefined) {
        return shape;
    }

    return bodyShapeOf(model, models, new Set([...seen, name]));
}

/** Whether the property, or the items of a list of them, says this of the field. */
export function isSaidBy(property: Record<string, unknown>, name: string, value: unknown): boolean {
    return [property, asRecord(property['items'])].some(
        (place) => place[name] !== undefined && exactJsonText(place[name]) === exactJsonText(value),
    );
}

/** What the row says of its field, in the words of a schema. */
function saidOf(field: Line, meta: KeyValueMeta | undefined): [string, unknown][] {
    const declared = parsedSchema(declaredSchemaOf({ schema: field.schema, meta })) ?? {};

    return Object.entries({
        ...declared,
        ...(field.description !== '' && { description: field.description }),
        ...(field.kind === 'file' && { format: 'binary' }),
    });
}

/**
 * Whether the schema of the body leaves unsaid something of a field: the field itself when it is
 * off and unnamed, its description, what it declares of its values, or whether it is required.
 */
function isSaidApart(field: Line, shape: Record<string, unknown>): boolean {
    const properties = asRecord(shape['properties']);
    const meta = keyValueMetaSchema.safeParse(field.meta).data;
    const property = asRecord(properties[field.key]);
    const required = field.required ?? meta?.required;
    const asked = [shape['required']].flat().includes(field.key);
    const gone = !field.enabled && field.key !== '' && !Object.hasOwn(properties, field.key);

    return (
        gone ||
        (required !== undefined && required !== asked) ||
        !saidOf(field, meta).every(([name, value]) => isSaidBy(property, name, value))
    );
}

/**
 * Whether a form loses something of a field: the value of one switched off or the file a field
 * names, which no schema says, and, when the request writes the schema of its body, whatever the
 * field says of itself that the schema does not. A request without one has its rows written as it.
 */
export function holdsUnsaidField(
    { bodySchema, fields }: { bodySchema: string; fields: readonly Line[] },
    models: ModelSchemas,
): boolean {
    const shape = bodySchema === '' ? undefined : bodyShapeOf(bodySchema, models);

    return fields.some(
        (field) =>
            ((!field.enabled || field.kind === 'file') && field.value !== '') ||
            (shape !== undefined && isSaidApart(field, shape)),
    );
}
