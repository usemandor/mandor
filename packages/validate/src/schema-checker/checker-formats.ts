import type { Draft, JsonSchemaValidator } from 'json-schema-library';

/**
 * The formats no empty text is one of. The library lets the empty text through each of them, and
 * a date left blank is not a date.
 */
const NEVER_EMPTY = [
    'date',
    'date-time',
    'email',
    'idn-email',
    'ipv4',
    'ipv6',
    'iri',
    'time',
    'uri',
    'url',
    'uuid',
];

/** The largest int64 reads back as 2 ** 63, the next double up: that bound is taken too. */
const INT64 = 2 ** 63;
const INT32 = 2 ** 31;

function readsAsBase64(text: string): boolean {
    try {
        atob(text);

        return true;
    } catch {
        return false;
    }
}

/** What OpenAPI names beside JSON Schema: each says nothing of a value of another type. */
const OPENAPI: Record<string, (value: unknown) => boolean> = {
    byte: (value) => typeof value !== 'string' || readsAsBase64(value),
    int32: (value) =>
        typeof value !== 'number' || (Number.isInteger(value) && value >= -INT32 && value < INT32),
    int64: (value) =>
        typeof value !== 'number' || (Number.isInteger(value) && Math.abs(value) <= INT64),
};

/** A format that refuses what does not meet it, and leaves the rest to the one behind. */
function refusing(
    format: string,
    meets: (value: unknown) => boolean,
    behind?: JsonSchemaValidator,
): JsonSchemaValidator {
    return (options) => {
        const { data, node, pointer } = options;

        if (meets(data)) {
            return behind?.(options);
        }

        const code = `format-${format}-error`;

        // The library words only the codes it has a text for; the issue of the package is worded
        // from the rule, so this one is never read.
        return node.createError(code, { value: data, pointer, schema: node.schema }, code);
    };
}

function notEmpty(value: unknown): boolean {
    return value !== '';
}

/** The formats of a draft, with the empty text refused and the ones of OpenAPI added. */
export function withOwnFormats(formats: Draft['formats']): Draft['formats'] {
    const filled = NEVER_EMPTY.map((name): [string, JsonSchemaValidator] => [
        name,
        refusing(name, notEmpty, formats[name]),
    ]);
    const added = Object.entries(OPENAPI).map(([name, meets]): [string, JsonSchemaValidator] => [
        name,
        refusing(name, meets),
    ]);

    return { ...formats, ...Object.fromEntries([...filled, ...added]) };
}
