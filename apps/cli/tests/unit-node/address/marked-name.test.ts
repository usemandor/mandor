import { describe, expect, it } from 'vitest';

import { markedName } from '../../../src/address/marked-name.js';

describe('a name with the mark of its request', () => {
    it('goes after the method', () => {
        expect(markedName('/orders', 'GET')).toBe('GET /orders');
    });

    it('is not told the method twice, and a word that only begins alike is no method', () => {
        expect(markedName('GET /orders', 'GET')).toBe('GET /orders');
        expect(markedName('GETTING started', 'GET')).toBe('GET GETTING started');
    });

    it('is left alone with no mark', () => {
        expect(markedName('Orders', undefined)).toBe('Orders');
    });
});
