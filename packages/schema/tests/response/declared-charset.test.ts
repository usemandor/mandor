import { describe, expect, it } from 'vitest';

import { charsetOf, declaredTypeOf } from '../../src/response/declared-charset.js';

describe('charsetOf', () => {
    it('names the decoder of the charset a type declares, as the platform calls it', () => {
        expect(charsetOf('text/html; charset=ISO-8859-1')).toBe('windows-1252');
        expect(charsetOf('text/plain;charset="shift_jis"')).toBe('shift_jis');
    });

    it('reads utf-8 when the type names no charset, or one nobody knows', () => {
        expect(charsetOf('text/plain')).toBe('utf-8');
        expect(charsetOf('text/plain; charset=klingon')).toBe('utf-8');
        expect(charsetOf('')).toBe('utf-8');
    });
});

describe('declaredTypeOf', () => {
    const headers: [string, string][] = [['Content-Type', 'text/plain; charset=latin1']];

    it('reads the type off the headers, parameters included, or nothing', () => {
        expect(declaredTypeOf({ body: null, headers })).toBe('text/plain; charset=latin1');
        expect(declaredTypeOf({ body: null, headers: [] })).toBe('');
        expect(declaredTypeOf({ body: null, headers, bodyType: 'application/json' })).toBe(
            'application/json',
        );
    });

    it('takes the type kept with a body written to disk', () => {
        const body = { kind: 'stored' as const, ref: 'a', bytes: 1, contentType: 'text/csv' };

        expect(declaredTypeOf({ body, headers })).toBe('text/csv');
    });
});
