import { BigLiteral } from './big-literal.js';

/** `Struct` and `Value` hold doubles, so a long integer is read as one. */
export function plainNumbers(value: unknown): unknown {
    if (value instanceof BigLiteral) {
        return Number(value.source);
    }

    if (Array.isArray(value)) {
        return value.map(plainNumbers);
    }

    if (typeof value !== 'object' || value === null) {
        return value;
    }

    return Object.fromEntries(
        Object.entries(value).map(([key, item]) => [key, plainNumbers(item)]),
    );
}
