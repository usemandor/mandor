import { uncheckedPatterns } from '@mandor/validate';

import { ExactNumber } from '../format/exact-number.js';

import { composed, fits, isTooDeep, type Walk } from './variable-schema.js';

/** The bounds of a number, each with what a number must be to keep it. */
const BOUNDS: Readonly<Record<string, (number: number, bound: number) => boolean>> = {
    minimum: (number, bound) => number >= bound,
    maximum: (number, bound) => number <= bound,
    exclusiveMinimum: (number, bound) => number > bound,
    exclusiveMaximum: (number, bound) => number < bound,
};

/** A length is counted in code points, as a validator does. */
export function fitsLength(
    text: string,
    { minLength, maxLength }: Record<string, unknown>,
): boolean {
    const length = text.match(/./gsu)?.length ?? 0;
    const short = typeof minLength === 'number' && length < minLength;
    const long = typeof maxLength === 'number' && length > maxLength;

    return !short && !long;
}

/** A pattern too costly to run, or unreadable, is one the value is not known to keep. */
function fitsPattern(text: string, pattern: unknown): boolean {
    if (typeof pattern !== 'string') {
        return true;
    }

    if (uncheckedPatterns(JSON.stringify({ pattern })).length > 0) {
        return false;
    }

    try {
        return new RegExp(pattern, pattern.includes('\\p{') ? 'u' : '').test(text);
    } catch {
        return false;
    }
}

function fitsBounds(value: unknown, schema: Record<string, unknown>): boolean {
    const number = typeof value === 'number' || value instanceof ExactNumber;

    return (
        !number ||
        Object.entries(BOUNDS).every(([word, keeps]) => {
            const bound = schema[word];

            return typeof bound !== 'number' || keeps(Number(String(value)), bound);
        })
    );
}

function fitsLimits(value: unknown, schema: Record<string, unknown>): boolean {
    if (typeof value !== 'string') {
        return fitsBounds(value, schema);
    }

    return fitsLength(value, schema) && fitsPattern(value, schema['pattern']);
}

/**
 * Whether an example written for a whole may also tell one of its fields: the field takes its
 * type and its named values, and a single value keeps the limits the field sets. A `format` is a
 * note to the reader and refuses nothing.
 */
export function meets(value: unknown, schema: unknown, walk: Walk): boolean {
    if (!fits(value, schema, walk)) {
        return false;
    }

    if (typeof schema !== 'object' || schema === null || isTooDeep(walk)) {
        return true;
    }

    const own = schema as Record<string, unknown>;
    const deeper = { ...walk, depth: walk.depth + 1 };

    return fitsLimits(value, own) && composed(value, own, deeper, meets);
}
