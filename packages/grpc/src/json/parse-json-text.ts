import { wordsOfThrown } from '../words-of-thrown.js';

import { assertUniqueKeys } from './assert-unique-keys.js';
import { BigLiteral } from './big-literal.js';
import { MessageError } from './message-error.js';

/** Reads what the person typed without dropping a key or a digit. A blank text is `{}`. */
export function parseJsonText(text: string): unknown {
    if (text.trim() === '') {
        return {};
    }

    const value = read(text);

    assertUniqueKeys(text);

    return value;
}

function read(text: string): unknown {
    try {
        return JSON.parse(text, keepBigIntegers) as unknown;
    } catch (error) {
        throw new MessageError([], `the message is not JSON: ${wordsOfThrown(error)}`);
    }
}

function keepBigIntegers(_key: string, value: unknown, context?: { source: string }): unknown {
    const inexact = typeof value === 'number' && !Number.isSafeInteger(value);
    const source = context?.source ?? '';

    return inexact && /^-?\d+$/.test(source) ? new BigLiteral(source) : value;
}
