import { MessageError } from './message-error.js';

/** A JSON object, as `JSON.parse` makes it: not a list, a number or a `null`. */
export function requireObject(value: unknown, path: readonly string[]): Record<string, unknown> {
    const plain =
        typeof value === 'object' &&
        value !== null &&
        Object.getPrototypeOf(value) === Object.prototype;

    if (!plain) {
        throw new MessageError(path, 'expected an object');
    }

    return value as Record<string, unknown>;
}
