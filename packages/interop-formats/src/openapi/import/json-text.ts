import { exactJsonOf, isRecord } from '@mandor/interop-core';

import { followed } from '../document/followed.js';
import { exampleText } from './example-text.js';

/** The media types whose body is JSON, parameters aside. */
const JSON_TYPE = /^(application\/json|[^;]*\+json)$/iu;

/** What a schema says a value of it may be, its alternatives included when it names no type. */
function typesOf(schema: Record<string, unknown>, root: Record<string, unknown>): unknown[] {
    const said = followed(schema, root);

    if (said['type'] !== undefined) {
        return [said['type']].flat();
    }

    return [said['anyOf'], said['oneOf']]
        .flat()
        .filter(isRecord)
        .flatMap((each) => typesOf(each, root));
}

function isOnlyText(schema: Record<string, unknown>, root: Record<string, unknown>): boolean {
    const types = typesOf(schema, root);

    return types.includes('string') && !types.includes('object') && !types.includes('array');
}

/** A text that already is a JSON string, or that only is one once its variables are resolved. */
function isWritten(value: string): boolean {
    return value.includes('{{') || typeof exactJsonOf(value) === 'string';
}

/**
 * The text of a value of a media type. A text the schema of a JSON body calls a text is written
 * as a JSON string: bare, the body would not be JSON.
 */
export function mediaText(
    value: unknown,
    contentType: string,
    schema: Record<string, unknown>,
    root: Record<string, unknown>,
): string {
    const isJson = JSON_TYPE.test(contentType.replace(/;.*$/u, '').trim());

    if (isJson && typeof value === 'string' && isOnlyText(schema, root) && !isWritten(value)) {
        return JSON.stringify(value);
    }

    return exampleText(value);
}
