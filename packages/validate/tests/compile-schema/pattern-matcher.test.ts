import { describe, expect, it } from 'vitest';

import { nameRegex, patternMatcher } from '../../src/compile-schema/pattern-matcher.js';
import { flagsOf, uncheckedPattern } from '../../src/compile-schema/pattern-risk.js';
import { mulberry32 } from '../../src/schema-to-value/random.js';

const DURATION = '([0-9]{1,6}D)?(?:T([0-9]{1,6}H)?([0-9]{1,6}M)?([0-9]{1,6}S)?)?$';

const PATTERNS = [
    `^P(?=[0-9]|T[0-9])([0-9]{1,6}W)?${DURATION}`,
    `^(?=P[0-9]|PT[0-9])P([0-9]{1,6}W)?${DURATION}`,
    '^(?=.{1,64}$)[A-Za-z0-9_+-]+(?:/[A-Za-z0-9_+-]+)*$',
    '^(?=.*[A-Z])(?=.*\\d).{8,}$',
    '^(?!000)\\d{3}$',
    '^(?!admin$)[a-z_]+$',
    '^P(?!T$)[0-9T]+[DH]?$',
    '^(?=.*\\d)\\p{L}[\\p{L}\\d]{3,}$',
];

/** What the texts are made of: the letters the patterns tell apart, and whole words of theirs. */
const TOKENS = [
    ...['P', 'T', 'W', 'D', 'H', 'M', 'S', 'a', 'A', 'x', 'ñ', '😀', '_', '-', '+', '/', '.', ' '],
    ...['0', '1', '12', '000', '123', 'P1D', 'PT', '1H', 'admin', 'a'.repeat(40)],
];

/** Hundreds of texts of up to eight tokens, the same ones on every run. */
function texts(): string[] {
    const random = mulberry32(20_261_230);
    const one = (): string => TOKENS[Math.floor(random() * TOKENS.length)] ?? '';
    const drawn = Array.from({ length: 1_500 }, () =>
        Array.from({ length: Math.floor(random() * 9) }, one).join(''),
    );

    return [...TOKENS, ...drawn];
}

describe('a pattern checked by its parts', () => {
    /** The whole pattern, on the backtracking engine, is what the parts have to say again. */
    it.each(PATTERNS)('says of every text what %s says whole', (pattern) => {
        const whole = new RegExp(pattern, flagsOf(pattern));
        const matcher = patternMatcher(pattern);
        const read = texts().map((text) => ({ text, matches: matcher.test(text) }));

        expect(uncheckedPattern(pattern)).toBe(false);
        expect(read).toEqual(texts().map((text) => ({ text, matches: whole.test(text) })));
        expect(new Set(read.map(({ matches }) => matches))).toEqual(new Set([true, false]));
    });

    it('keeps the text it was written as', () => {
        expect(patternMatcher('^(?!000)\\d{3}$').source).toBe('^(?!000)\\d{3}$');
    });
});

describe('a long text', () => {
    /** On the backtracking engine each of these takes minutes on this text, and seconds on 60 KB. */
    it.each(['^\\d*\\d*y$', '\\d+y', '^(?=.*.*y)\\d+$', '^(?!.*.*y)\\d*\\d*y$'])(
        'is answered by the linear engine for %s',
        (pattern) => {
            expect(uncheckedPattern(pattern)).toBe(false);
            expect(patternMatcher(pattern).test('1'.repeat(1_000_000))).toBe(false);
        },
    );

    it('means the same as a short one', () => {
        const matcher = patternMatcher('^(?=.*[A-Z])[a-zA-Z]+$');

        expect(matcher.test(`${'a'.repeat(10_000)}A`)).toBe(true);
        expect(matcher.test('a'.repeat(10_000))).toBe(false);
    });

    it('stays on the regex of a pattern that needs unicode', () => {
        expect(patternMatcher('^\\p{L}+$').test('ñ'.repeat(10_000))).toBe(true);
    });
});

describe('the regex property names are read with', () => {
    /** With `u`, a pattern built to backtrack never reaches the linear engine. */
    it('reads without u a pattern that does not need it', () => {
        expect(nameRegex('^(a+)+$')?.flags).toBe('');
        expect(nameRegex('^\\p{L}+$')?.flags).toBe('u');
        expect(nameRegex('\\p{L}+')?.flags).toBe('u');
    });

    it('answers by parts for a pattern that opens with a lookahead', () => {
        expect(nameRegex('^(?!x-)[a-z-]+$')?.test('name')).toBe(true);
        expect(nameRegex('^(?!x-)[a-z-]+$')?.test('x-name')).toBe(false);
    });

    it('gives none for a text that is no regex, or for a pattern the checker leaves out', () => {
        expect(nameRegex('(')).toBeNull();
        expect(nameRegex('^(a|aa){1,40}$')).toBeNull();
        expect(nameRegex('^(\\p{L}+)+$')).toBeNull();
    });
});
