import { describe, expect, it } from 'vitest';

import { lineOf } from '../../src/contract/line-of.js';

describe('finding a line', () => {
    it('counts from one, and says nothing when the piece is not there', () => {
        expect(lineOf('a\nb\nc', 'c')).toBe(3);
        expect(lineOf('a', 'z')).toBeUndefined();
        expect(lineOf('a', undefined)).toBeUndefined();
    });
});
