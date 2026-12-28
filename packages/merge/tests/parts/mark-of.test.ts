import { describe, expect, it } from 'vitest';

import { markOf } from '../../src/parts/mark-of.js';

describe('the span that sets two lines apart', () => {
    it('covers whole words', () => {
        expect(markOf('"total": 100,', '"total": 120,')).toEqual([
            [9, 12],
            [9, 12],
        ]);
    });

    it('is empty on the side that lacks what the other adds', () => {
        expect(markOf('a, c', 'a, b, c')).toEqual([
            [3, 3],
            [3, 6],
        ]);
    });

    it('is nothing when the lines share neither start nor end', () => {
        expect(markOf('one', 'two')).toBeUndefined();
    });
});
