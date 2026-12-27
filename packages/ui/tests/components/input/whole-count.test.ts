import { describe, expect, it } from 'vitest';

import { isWholeCount, saysWholeCount } from '../../../src/components/input/whole-count.js';

describe('a whole count typed in a box', () => {
    it('keeps digits that reach the floor', () => {
        expect(isWholeCount('3', 1)).toBe(true);
        expect(isWholeCount('0', 0)).toBe(true);
    });

    it('turns down what is half written, signed, fractional or under the floor', () => {
        expect(isWholeCount('', 0)).toBe(false);
        expect(isWholeCount('-1', 0)).toBe(false);
        expect(isWholeCount('1.5', 0)).toBe(false);
        expect(isWholeCount('0', 1)).toBe(false);
    });
});

describe('a draft that says the count of its owner', () => {
    it('is the same whole count, however it is written', () => {
        expect(saysWholeCount('030', 30, 0)).toBe(true);
        expect(saysWholeCount('3', 30, 0)).toBe(false);
        expect(saysWholeCount('', 0, 0)).toBe(false);
    });
});
