import { describe, expect, it } from 'vitest';

import { encodePathValue } from '../../src/index.js';

describe('the value of a path parameter as it is sent', () => {
    it('keeps an escape written in it, and encodes the rest to sit in one segment', () => {
        expect(encodePathValue('grupo%2Fapi/a b?c#d+e')).toBe('grupo%2Fapi%2Fa%20b%3Fc%23d%2Be');
    });

    it('encodes a percent sign that starts no escape', () => {
        expect(encodePathValue('100% %ZZ %4')).toBe('100%25%20%25ZZ%20%254');
    });
});

describe('a matrix or a label expansion as the value of a path parameter', () => {
    it('travels with its marks as written, and the rest encoded', () => {
        expect(encodePathValue(';color=blue,black;size=a b/c')).toBe(
            ';color=blue,black;size=a%20b%2Fc',
        );
    });

    it('keeps them in a label one as well', () => {
        expect(encodePathValue('.R=100.G=a b,c')).toBe('.R=100.G=a%20b,c');
    });

    it('is only a value that opens as one', () => {
        expect(encodePathValue('a;b=c,d')).toBe('a%3Bb%3Dc%2Cd');
    });
});
