import { describe, expect, it } from 'vitest';

import { mergedOrder } from '../../src/undo/merged-order.js';

describe('the order with what comes back', () => {
    const before = ['a', 'b', 'c', 'd'];

    it('puts each key after the nearest of the ones it followed that is still there', () => {
        const moves = { bring: new Set(['b', 'c']), drop: new Set<string>() };

        expect(mergedOrder(['d', 'a'], before, moves)).toEqual(['d', 'a', 'b', 'c']);
    });

    it('puts first what followed nothing that is there', () => {
        const moves = { bring: new Set(['a']), drop: new Set<string>() };

        expect(mergedOrder(['x'], before, moves)).toEqual(['a', 'x']);
    });

    it('lets go of what leaves and repeats nothing', () => {
        const moves = { bring: new Set(['a', 'z']), drop: new Set(['b']) };

        expect(mergedOrder(['a', 'b', 'x'], before, moves)).toEqual(['a', 'x']);
    });
});
