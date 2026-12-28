import {
    recordAt,
    exactJsonOf,
    type Hoisted,
    parsedSchema,
    type ExactNumber,
    isRecord,
    longNumberOf,
} from '@mandor/interop-core';

import { followed, propertiesOf } from '../document/followed.js';

/** The content types that send their fields as texts, each under its name. */
const FORM = /^(?:application\/x-www-form-urlencoded|multipart\/form-data)/iu;

/**
 * The value an example carries, read the other way of what an import writes: the content types
 * that speak JSON hold structures, and their text parses to the structure it came from, its
 * long numbers held as written — a text stays a text, and what no JSON says exactly was never
 * one, so it leaves as written. Every other content type speaks plain text, and
 * nothing to parse.
 */
export function exampleValue(text: string, contentType: string): unknown {
    const type = contentType.replace(/;.*$/u, '').trim().toLowerCase();

    if (
        type !== 'application/json' &&
        !type.endsWith('+json') &&
        type !== 'application/x-www-form-urlencoded' &&
        type !== 'multipart/form-data'
    ) {
        return text;
    }

    const value = exactJsonOf(text);

    return value === undefined || typeof value === 'string' ? text : value;
}

/** The schema of a text as its types are read, what it calls by name among its definitions. */
export function readSchema(
    text: string | undefined,
    { opened }: Hoisted,
): Record<string, unknown> | undefined {
    const schema = parsedSchema(text);

    return schema === undefined ? undefined : opened(schema);
}

type Typed = number | boolean | ExactNumber | undefined;

/** A whole number as JSON writes one. */
const INTEGER = /^-?\d+$/u;

/** How a schema type reads a typed text: the value it would be, when the type has one that is not a text. */
const TYPED: Readonly<Record<string, (text: string) => Typed>> = {
    boolean: (text) => (text === 'true' || text === 'false' ? text === 'true' : undefined),
    integer: (text) => {
        const long = INTEGER.test(text) ? longNumberOf(text) : undefined;

        return long ?? (Number.isSafeInteger(Number(text)) ? Number(text) : undefined);
    },
    number: (text) =>
        longNumberOf(text) ?? (Number.isFinite(Number(text)) ? Number(text) : undefined),
};

/**
 * The example of a parameter, with the type its schema names, so it does not contradict it. Only
 * a text that writes the value back exactly is read: `007`, `1.0`, a whole number past
 * what a double counts that no JSON writes so, or a `{{name}}` stay as written, and an import reads each back as the same text.
 */
export function typedExample(text: string, schema: Record<string, unknown> | undefined): unknown {
    for (const type of [schema?.['type']].flat()) {
        const value = TYPED[String(type)]?.(text);

        if (value !== undefined && String(value) === text) {
            return value;
        }
    }

    return text;
}

/**
 * The example of a body: as its content type speaks it, and in a form each field with the type
 * the property of its name asks for, or the example would contradict its own schema.
 */
export function bodyExample(
    { value, contentType }: { value: string; contentType: string },
    schema: Record<string, unknown> | undefined,
): unknown {
    const example = exampleValue(value, contentType);

    if (!FORM.test(contentType) || !isRecord(example)) {
        return example;
    }

    const root = schema ?? {};
    const property = propertiesOf(root);

    return Object.fromEntries(
        Object.entries(example).map(([name, held]) => [
            name,
            typedField(held, property(name), root),
        ]),
    );
}

function typedField(
    held: unknown,
    schema: Record<string, unknown>,
    root: Record<string, unknown>,
): unknown {
    if (Array.isArray(held)) {
        const items = followed(recordAt(schema, 'items'), root);

        return held.map((item) => typedField(item, items, root));
    }

    return typeof held === 'string' ? typedExample(held, schema) : held;
}
