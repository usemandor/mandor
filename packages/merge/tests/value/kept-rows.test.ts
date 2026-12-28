import { describe, expect, it } from 'vitest';

import { KeptRows, keptRows } from '../../src/value/kept-rows.js';

describe('the rows a place of a list holds', () => {
    it('are none, one or the two that were kept', () => {
        expect(keptRows(undefined)).toEqual([]);
        expect(keptRows({ key: 'a' })).toEqual([{ key: 'a' }]);
        expect(keptRows(new KeptRows([1, 2]))).toEqual([1, 2]);
    });
});
