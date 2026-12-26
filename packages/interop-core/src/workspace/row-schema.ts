import type { KeyValueMeta } from '@mandor/schema';

type ValueType = NonNullable<KeyValueMeta['type']>;

/** A typed value reads as the type of its row; one that does not read stays as it was written. */
const READ: Readonly<Record<ValueType, (text: string) => unknown>> = {
    boolean: (text) => (text === 'true' || text === 'false' ? text === 'true' : text),
    integer: (text) => (Number.isInteger(Number(text)) ? Number(text) : text),
    number: (text) => (Number.isFinite(Number(text)) ? Number(text) : text),
    string: (text) => text,
};

/** The bounds a type names: a number by its value, a text by its length. */
const BOUNDS: Readonly<Partial<Record<ValueType, readonly [string, string]>>> = {
    integer: ['minimum', 'maximum'],
    number: ['minimum', 'maximum'],
    string: ['minLength', 'maxLength'],
};

/**
 * The JSON Schema a row promises through the details typed beside it: its type, default, allowed
 * values, bounds and whether it is deprecated. None when the row promises none of them.
 */
export function schemaOfMeta(meta: KeyValueMeta | undefined): string | undefined {
    if (meta === undefined) {
        return undefined;
    }

    const schema = {
        ...(meta.type === undefined ? {} : { type: meta.type }),
        ...valuesOf(meta),
        ...boundsOf(meta),
        ...(meta.deprecated === true ? { deprecated: true } : {}),
    };

    return Object.keys(schema).length === 0 ? undefined : JSON.stringify(schema);
}

/** The default and the allowed values, each read as the type of the row. */
function valuesOf({ type, default: fallback = '', enumValues = '' }: KeyValueMeta) {
    const read = READ[type ?? 'string'];
    const allowed = enumValues
        .split(',')
        .map((value) => value.trim())
        .filter((value) => value !== '');

    return {
        ...(fallback === '' ? {} : { default: read(fallback) }),
        ...(allowed.length === 0 ? {} : { enum: allowed.map(read) }),
    };
}

function boundsOf({ type, min, max }: KeyValueMeta): Record<string, number> {
    const names = type === undefined ? undefined : BOUNDS[type];
    const bounds: Record<string, number> = {};

    for (const [index, text] of [min, max].entries()) {
        const value = numberIn(text);
        const name = names?.[index];

        if (name !== undefined && value !== undefined) {
            bounds[name] = value;
        }
    }

    return bounds;
}

/** A bound as a person types it, `5` or `>=5`; none when it names no number. */
function numberIn(text: string | undefined): number | undefined {
    const bare = (text ?? '').trim().replace(/^[<>]=?\s*/u, '');

    return bare === '' || !Number.isFinite(Number(bare)) ? undefined : Number(bare);
}
