import { describe, expect, it } from 'vitest';

import { backtracksLittle } from '../../src/compile-schema/bounded-backtracking.js';

const MEGA = 1_000_000;
const LETTERS = 'á'.repeat(MEGA);

/**
 * What `backtracksLittle` lets through runs on the backtracking engine alone, so each is run on a
 * text of a megabyte shaped to make it give up every place it took: the run must end. The time of
 * the test is the guard.
 */
describe('a u pattern that cannot run away', () => {
    it.each([
        ['^\\p{L}+$', `${LETTERS}1`],
        ['^[\\p{L} ]+$', `${LETTERS}1`],
        ['^\\p{Lu}?\\p{Ll}+$', `A${'b'.repeat(MEGA)}1`],
        ['^\\p{L}{0,127}\\p{L}+$', `${LETTERS}1`],
        ['^\\p{L}+\\p{L}{0,127}$', `${LETTERS}1`],
        ['^(?:\\p{L}\\p{N})+$', `${'a1'.repeat(MEGA / 2)}!`],
        ['^(?:a|b)\\p{L}+(?:c|d)1$', `a${'c'.repeat(MEGA)}2`],
        ['^\\p{L}+a{500}b{499}$', `${'a'.repeat(MEGA)}1`],
    ])('takes %s and ends on a megabyte made against it', (pattern, text) => {
        expect(backtracksLittle(pattern)).toBe(true);
        expect(new RegExp(pattern, 'u').test(text)).toBe(false);
    });

    it.each(['\\p{L}+', '^a|b$', '^\\p{L}*\\p{L}*$', '^\\p{L}{2,}\\p{L}+$'])(
        'does not take %s',
        (pattern) => {
            expect(backtracksLittle(pattern)).toBe(false);
        },
    );
});
