import { describe, expect, it } from 'vitest';

import { fitsLength, meets } from '../../src/workspace/example-meets.js';

function metBy(value: unknown, schema: Record<string, unknown>): boolean {
    return meets(value, schema, { root: schema, depth: 0 });
}

describe('an example a field is told by', () => {
    it.each([
        ['a text within its length', 'ab', { minLength: 2, maxLength: 2 }],
        ['a text of its pattern, by code points', 'ñ', { pattern: '^\\p{L}$' }],
        ['a number within its bounds', 3, { minimum: 3, maximum: 3 }],
        ['a text of one of its shapes', 'a', { anyOf: [{ maxLength: 0 }, { maxLength: 1 }] }],
        ['a format, which is only a note', 'x', { type: 'string', format: 'email' }],
    ])('is taken when it is %s', (_name, value, schema) => {
        expect(metBy(value, schema)).toBe(true);
    });

    it.each([
        ['a text past every shape', 'ab', { oneOf: [{ maxLength: 0 }, { maxLength: 1 }] }],
        ['a text of an unreadable pattern', 'a', { pattern: '(' }],
        ['a number at an excluded bound', 3, { exclusiveMinimum: 3 }],
    ])('is refused when it is %s', (_name, value, schema) => {
        expect(metBy(value, schema)).toBe(false);
    });

    it('counts a length in code points', () => {
        expect(fitsLength('\u{1F680}', { maxLength: 1 })).toBe(true);
    });
});
