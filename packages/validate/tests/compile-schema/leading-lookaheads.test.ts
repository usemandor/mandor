import { describe, expect, it } from 'vitest';

import { leadingLookaheads } from '../../src/compile-schema/leading-lookaheads.js';

describe('the lookaheads a pattern opens with', () => {
    it('come apart from the rest, which still starts at the start', () => {
        expect(leadingLookaheads('^(?=.*[A-Z])(?!(?:a|b)$).{8,}$')).toEqual({
            inside: ['.*[A-Z]', '(?:a|b)$'],
            rest: '^.{8,}$',
        });
        expect(leadingLookaheads('^(?=[)(]+x)')).toEqual({ inside: ['[)(]+x'], rest: '^' });
    });

    it.each([
        ['one that does not start at the start', '(?=a)b'],
        ['one after something else', '^a(?=b)'],
        ['one repeated, which is asked more than once', '^(?=a){1,3}b'],
        ['one made optional', '^(?=a)?b'],
        ['one that never closes', '^(?=a'],
    ])('leave in place %s', (_name, pattern) => {
        expect(leadingLookaheads(pattern)).toEqual({ inside: [], rest: pattern });
    });

    it('are read apart ten at most', () => {
        const { inside, rest } = leadingLookaheads(`^${'(?=a)'.repeat(11)}b`);

        expect(inside).toHaveLength(10);
        expect(rest).toBe('^(?=a)b');
    });
});
