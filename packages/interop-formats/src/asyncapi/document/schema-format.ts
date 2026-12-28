import { isRecord, mapSubschemas, type Schema } from '@mandor/interop-core';

/** The formats that write a schema as JSON Schema does: those of AsyncAPI and its own. */
const JSON_SCHEMA = /^application\/(?:vnd\.aai\.asyncapi|schema)(?:\+(?:json|yaml))?(?:;|$)/iu;

/** Each limit and the keyword draft-04 said with a yes or a no whether it is left out. */
const LIMITS = [
    ['minimum', 'exclusiveMinimum'],
    ['maximum', 'exclusiveMaximum'],
] as const;

export function writesJsonSchema(format: unknown): boolean {
    return typeof format === 'string' && JSON_SCHEMA.test(format);
}

/**
 * The schema as every version of the document reads it: taken out of the object that says which
 * format writes it, when that format is JSON Schema. `said` is that format where the older
 * specification says it, beside the schema. A schema of any other language goes with its format
 * around it, as the later specification writes it: beside the schema that one refuses it.
 */
export function plainSchema(node: unknown, said?: unknown): unknown {
    if (said !== undefined) {
        return writesJsonSchema(said) ? laterSchema(node) : { schemaFormat: said, schema: node };
    }

    return isRecord(node) && writesJsonSchema(node['schemaFormat']) && node['schema'] !== undefined
        ? laterSchema(node['schema'])
        : node;
}

/** What a message carries beside its payload, its headers written as the payload is. */
export function plainExtras(extras: Record<string, unknown>): Record<string, unknown> {
    const { headers, ...rest } = extras;

    return { ...rest, ...(headers !== undefined && { headers: plainSchema(headers) }) };
}

function laterSchema(node: unknown): unknown {
    return isRecord(node) ? mapSubschemas(LIMITS.reduce(withLimit, node), laterSchema) : node;
}

/** A limit left out is the number itself in every draft after the fourth. */
function withLimit(node: Schema, [limit, exclusive]: (typeof LIMITS)[number]): Schema {
    const leftOut = node[exclusive];

    if (typeof leftOut !== 'boolean') {
        return node;
    }

    const kept = Object.entries(node).filter(
        ([key]) => key !== exclusive && !(leftOut && key === limit),
    );
    const said = leftOut && node[limit] !== undefined;

    return { ...Object.fromEntries(kept), ...(said && { [exclusive]: node[limit] }) };
}
