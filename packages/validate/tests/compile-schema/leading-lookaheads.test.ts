import { describe, expect, it } from 'vitest';

import { leadingLookaheads } from '../../src/compile-schema/leading-lookaheads.js';

describe('the lookaheads a pattern opens with', () => {
    it('come apart from the rest, each as a pattern of its own that starts at the start', () => {
        expect(leadingLookaheads('^(?=.*[A-Z])(?!(?:a|b)$).{8,}$')).toEqual({
            asked: [
                { inside: '.*[A-Z]', negated: false, part: '^(?:.*[A-Z])' },
                { inside: '(?:a|b)$', negated: true, part: '^(?:(?:a|b)$)' },
            ],
            rest: '^.{8,}$',
        });
        expect(leadingLookaheads('^(?=[)(]+x)').rest).toBe('^');
    });

    it('keeps the fixed letters written before them in front of every part', () => {
        expect(leadingLookaheads('^P(?=[0-9]|T[0-9])([0-9]W)?$')).toEqual({
            asked: [{ inside: '[0-9]|T[0-9]', negated: false, part: '^P(?:[0-9]|T[0-9])' }],
            rest: '^P([0-9]W)?$',
        });
        expect(leadingLookaheads('^v\\.(?!0)\\d+$')).toEqual({
            asked: [{ inside: '0', negated: true, part: '^v\\.(?:0)' }],
            rest: '^v\\.\\d+$',
        });
    });

    it.each([
        ['one that does not start at the start', '(?=a)b'],
        ['one after a repeated letter', '^a+(?=b)'],
        ['one after an optional letter', '^a?(?=b)'],
        ['one after a class', '^[ab](?=c)'],
        ['one after a group', '^(a)(?=b)'],
        ['one after a class escape', '^\\d(?=b)'],
        ['one repeated, which is asked more than once', '^(?=a){1,3}b'],
        ['one made optional', '^(?=a)?b'],
        ['one that never closes', '^(?=a'],
        ['one a branch of the whole pattern does without', '^(?=a)b|c'],
        ['one whose group is read back by the rest', '^(?=(a))\\1$'],
        ['one before a backreference of the rest', '^(?=x)(a)\\1$'],
        ['one before a named backreference', '^(?=x)(?<q>a)\\k<q>$'],
    ])('leave in place %s', (_name, pattern) => {
        expect(leadingLookaheads(pattern)).toEqual({ asked: [], rest: pattern });
    });

    it('are read apart ten at most', () => {
        const { asked, rest } = leadingLookaheads(`^${'(?=a)'.repeat(11)}b`);

        expect(asked).toHaveLength(10);
        expect(rest).toBe('^(?=a)b');
    });
});
