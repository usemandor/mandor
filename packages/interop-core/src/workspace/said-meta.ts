import { KEY_VALUE_TYPES, type KeyValueMeta } from '@mandor/schema';

import { ExactNumber } from '../format/exact-number.js';
import { parsedSchema } from '../format/parsed-schema.js';

/** What a row of a request says of its contract, wherever it keeps it. */
export type ContractRow = {
    schema?: string | undefined;
    required?: boolean | undefined;
    meta?: KeyValueMeta | undefined;
};

/** The keys that give a schema a shape none of the types of a row is. */
export const SHAPE_KEYS = [
    '$ref',
    'additionalProperties',
    'allOf',
    'anyOf',
    'discriminator',
    'items',
    'not',
    'oneOf',
    'patternProperties',
    'prefixItems',
    'properties',
    'required',
] as const;

type Schema = Record<string, unknown>;

/** The type of a schema when it is one a row can be given. */
function typeOf(schema: Schema): KeyValueMeta['type'] {
    return KEY_VALUE_TYPES.find((each) => each === schema['type']);
}

/** Whether a schema says a shape a row has no word for: a reference, a choice, a list. */
export function isComposite(schema: Schema): boolean {
    const otherType = schema['type'] !== undefined && typeOf(schema) === undefined;

    return otherType || SHAPE_KEYS.some((key) => Object.hasOwn(schema, key));
}

/**
 * What the contract of a row is going to say, in the words its type panel speaks: whether it is
 * required from the row, or else from what was typed beside it; the rest from its schema when it
 * has one, or else from what was typed. None when it says nothing.
 */
export function saidMetaOf(row: ContractRow): KeyValueMeta | undefined {
    const schema = parsedSchema(row.schema);
    const words = schema === undefined ? row.meta : wordsOf(schema);
    const required = row.required ?? row.meta?.required;
    const said = { ...words, ...(required === undefined ? {} : { required }) };

    return Object.keys(said).length === 0 ? undefined : said;
}

/** The words of a schema. What they cannot say of it is left unsaid, never guessed. */
function wordsOf(schema: Schema): KeyValueMeta {
    const deprecated: KeyValueMeta = schema['deprecated'] === true ? { deprecated: true } : {};

    if (isComposite(schema)) {
        return deprecated;
    }

    const type = typeOf(schema);

    return {
        ...(type === undefined ? {} : { type }),
        ...valueWords(schema),
        ...(type === 'integer' || type === 'number' ? boundWords(schema) : {}),
        ...deprecated,
    };
}

/** A scalar as it is typed in a field; anything else no field says. */
function textOf(value: unknown): string | undefined {
    if (value instanceof ExactNumber) {
        return value.literal;
    }

    const scalar = ['boolean', 'number', 'string'].includes(typeof value);

    return scalar ? String(value) : undefined;
}

function valueWords(schema: Schema): KeyValueMeta {
    const fallback = textOf(schema['default']);
    const allowed = listOf(schema['enum']);

    return {
        ...(fallback === undefined ? {} : { default: fallback }),
        ...(allowed === undefined ? {} : { enumValues: allowed }),
    };
}

/** Allowed values as one line with commas, when each of them reads back from it as it is. */
function listOf(values: unknown): string | undefined {
    if (!Array.isArray(values) || values.length === 0) {
        return undefined;
    }

    const texts = values.map(textOf);
    const fits = texts.every(
        (text) => text !== undefined && text !== '' && text.trim() === text && !text.includes(','),
    );

    return fits ? texts.join(', ') : undefined;
}

function boundWords(schema: Schema): KeyValueMeta {
    const min = boundOf(schema, ['minimum', 'exclusiveMinimum'], '>');
    const max = boundOf(schema, ['maximum', 'exclusiveMaximum'], '<');

    return {
        ...(min === undefined ? {} : { min }),
        ...(max === undefined ? {} : { max }),
    };
}

/**
 * One bound as a person types it, marked when it leaves its number out: by the number under the
 * excluding key, or by the `true` OpenAPI 3.0 writes there.
 */
function boundOf(
    schema: Schema,
    [inclusive, exclusive]: readonly [string, string],
    mark: string,
): string | undefined {
    const excluding = schema[exclusive];
    const number = textOf(schema[inclusive]);

    if (excluding === true) {
        return number === undefined ? undefined : `${mark}${number}`;
    }

    const beyond = excluding === false ? undefined : textOf(excluding);

    return beyond === undefined ? number : `${mark}${beyond}`;
}
