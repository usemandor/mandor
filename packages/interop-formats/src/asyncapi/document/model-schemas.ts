import { isRecord, recordAt, type Schema } from '@mandor/interop-core';

import { plainSchema } from './schema-format.js';

/** What Avro calls its types and JSON Schema never does. */
const AVRO_TYPES: ReadonlySet<unknown> = new Set(['record', 'enum', 'fixed', 'map']);

/**
 * Whether a schema of `components`, in its plain form, is a model: a JSON Schema. One written in
 * another language stays in the document as it came.
 */
export function isModelSchema(plain: unknown): boolean {
    if (!isRecord(plain)) {
        return typeof plain === 'boolean';
    }

    return plain['schemaFormat'] === undefined && !AVRO_TYPES.has(plain['type']);
}

/** The document with each schema of its `components` as JSON Schema writes it, where it can. */
export function withPlainSchemas(declared: Schema): Schema {
    const components = recordAt(declared, 'components');
    const schemas = Object.entries(recordAt(components, 'schemas'));

    if (schemas.length === 0) {
        return declared;
    }

    const plain = schemas.map(([name, said]): [string, unknown] => [name, plainSchema(said)]);

    return { ...declared, components: { ...components, schemas: Object.fromEntries(plain) } };
}
