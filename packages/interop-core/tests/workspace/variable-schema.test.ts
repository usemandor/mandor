import { describe, expect, it } from 'vitest';

import { fits, holdsVariable, isTooDeep, targetOf } from '../../src/workspace/variable-schema.js';

describe('a schema walked past its variables', () => {
    it('finds a variable at any depth', () => {
        expect(holdsVariable({ a: [1, { b: '{{c}}' }] })).toBe(true);
        expect(holdsVariable({ a: [1, 'c'] })).toBe(false);
    });

    it('follows only a pointer into the schema itself', () => {
        const root = { $defs: { a: { type: 'string' } } };

        expect(targetOf(root, '#/$defs/a')).toEqual({ type: 'string' });
        expect(targetOf(root, 'https://a.test/b')).toBe(false);
    });

    it('rules out what is written and fits no type, and gives up on what never ends', () => {
        const walk = { root: {}, depth: 0 };

        expect(fits(1, { type: 'string' }, walk)).toBe(false);
        expect(fits('{{a}}', { type: 'integer' }, walk)).toBe(true);
        expect(isTooDeep({ ...walk, depth: 33 })).toBe(true);
    });
});
