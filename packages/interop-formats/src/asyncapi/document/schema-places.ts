import { isRecord, type Schema } from '@mandor/interop-core';

type Write = (schema: Schema) => Schema;

/**
 * What a message carries beside its payload with each schema in it written by `write`: the
 * headers, and the key a Kafka record is sent with.
 */
export function withSchemaPlaces(
    extras: Record<string, unknown>,
    write: Write,
): Record<string, unknown> {
    const { headers, bindings } = extras;

    return {
        ...extras,
        ...(headers !== undefined && { headers: schemaAt(headers, write) }),
        ...(isRecord(bindings) && { bindings: withKafkaKey(bindings, write) }),
    };
}

/** A schema, alone or in the object that says which format writes it. */
function schemaAt(node: unknown, write: Write): unknown {
    if (!isRecord(node)) {
        return node;
    }

    return node['schemaFormat'] === undefined
        ? write(node)
        : { ...node, schema: schemaAt(node['schema'], write) };
}

function withKafkaKey(bindings: Schema, write: Write): Schema {
    const kafka = bindings['kafka'];

    return isRecord(kafka) && kafka['key'] !== undefined
        ? { ...bindings, kafka: { ...kafka, key: schemaAt(kafka['key'], write) } }
        : bindings;
}
