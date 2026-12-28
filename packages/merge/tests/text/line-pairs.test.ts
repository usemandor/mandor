import { describe, expect, it } from 'vitest';

import { linePairs } from '../../src/text/line-pairs.js';

describe('the pairs of equal lines a match walks', () => {
    it('adds those of every other list against the base', () => {
        expect(linePairs(['a', 'a', 'b'], ['a', 'c'], ['b'])).toBe(3);
    });
});
