import { describe, expect, it } from 'vitest';

import { alignedFields, headerQuote, quote } from '../../src/snippet/go-literal.js';

describe('a Go literal', () => {
    it('never lets a text close it', () => {
        expect(quote('a"b\\c\n\u0001\uFEFF')).toBe('"a\\"b\\\\c\\n\\x01\\ufeff"');
    });

    it('spells the bytes of a header past ASCII', () => {
        expect(headerQuote('é')).toBe('"\\xe9"');
        expect(headerQuote('plain')).toBe('"plain"');
    });

    it('lines up the values of its fields', () => {
        expect(
            alignedFields([
                ['a', '1'],
                ['bbb', '2'],
            ]),
        ).toEqual(['\ta:   1,', '\tbbb: 2,']);
    });
});
