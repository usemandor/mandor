import { exactJsonOf } from '@mandor/interop-core';

/**
 * The value an example carries, read the other way of what an import writes: the content types
 * that speak JSON hold structures, and their text parses to the structure it came from — a
 * text stays a text, and what no JSON says exactly was never one, so it leaves as written. Every
 * other content type speaks plain text, and nothing to parse.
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

/** How a schema type reads a typed text: the value it would be, when the type has one that is not a text. */
const TYPED: Readonly<Record<string, (text: string) => number | boolean | undefined>> = {
    boolean: (text) => (text === 'true' || text === 'false' ? text === 'true' : undefined),
    integer: (text) => (Number.isSafeInteger(Number(text)) ? Number(text) : undefined),
    number: (text) => (Number.isFinite(Number(text)) ? Number(text) : undefined),
};

/**
 * The example of a parameter, with the type its schema names, so it does not contradict it. Only
 * a text that writes the value back exactly is read: `007`, `1.0`, a number that would lose
 * digits or a `{{name}}` stay as written, and an import reads each back as the same text.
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
