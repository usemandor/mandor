import { describe, expect, it } from 'vitest';

import { exactJsonOf } from '../../src/format/exact-json.js';

describe('the value of a JSON text', () => {
    it('is what the text says', () => {
        expect(exactJsonOf('{"a":[1,"b",null,true]}')).toEqual({ a: [1, 'b', null, true] });
        expect(exactJsonOf('null')).toBeNull();
        expect(exactJsonOf('""')).toBe('');
    });

    it('is the same number however it is written', () => {
        expect(exactJsonOf('[1.0, 1e5, 10E-1, -0.50, 0.1, 0.00, 1.5e300, 100]')).toEqual([
            1, 100_000, 1, -0.5, 0.1, 0, 1.5e300, 100,
        ]);
    });

    it('is none when no JSON reads the text', () => {
        expect(exactJsonOf('{ "id": {{id}} }')).toBeUndefined();
        expect(exactJsonOf('')).toBeUndefined();
    });

    it('is none when a key is one the readers of a document drop', () => {
        expect(exactJsonOf('{"a":{"__proto__":{"admin":true}}}')).toBeUndefined();
        expect(exactJsonOf('{"constructor":1}')).toEqual({ constructor: 1 });
    });

    it('is none when a number would lose digits', () => {
        expect(exactJsonOf('{"id":9223372036854775807}')).toBeUndefined();
        expect(exactJsonOf('[0.12345678901234567890]')).toBeUndefined();
        expect(exactJsonOf('1e999')).toBeUndefined();
        expect(exactJsonOf('{"id":"9223372036854775807"}')).toEqual({ id: '9223372036854775807' });
    });
});
