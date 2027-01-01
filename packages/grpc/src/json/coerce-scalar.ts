import { isBase64 } from './base64-bytes.js';
import { BigLiteral } from './big-literal.js';
import { MessageError } from './message-error.js';

const NUMERIC = new Set([
    'double',
    'float',
    'int32',
    'uint32',
    'sint32',
    'fixed32',
    'sfixed32',
    'int64',
    'uint64',
    'sint64',
    'fixed64',
    'sfixed64',
]);

/** A scalar as the library should judge it, given the field that receives it. */
export function coerceScalar(type: string, value: unknown, path: readonly string[]): unknown {
    if (value instanceof BigLiteral) {
        // A string keeps every digit, and only a numeric field reads it as a number.
        return NUMERIC.has(type) ? value.source : Number(value.source);
    }

    if (type === 'bytes' && typeof value === 'string' && !isBase64(value)) {
        throw new MessageError(path, 'is not base64');
    }

    return value;
}
