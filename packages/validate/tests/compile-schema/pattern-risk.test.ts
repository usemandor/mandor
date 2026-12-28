import { describe, expect, it } from 'vitest';

import {
    nameRegex,
    uncheckedName,
    uncheckedPattern,
} from '../../src/compile-schema/pattern-risk.js';

/**
 * The runner sets the regex flags of the app: V8 reads a pattern that backtracks too much again
 * with its linear engine, and a pattern that engine does not take is the only one left exposed.
 */
describe('the patterns a schema keeps but no check reads', () => {
    it.each([
        ['a lookahead', '^(?=.*[0-9]).{8,}$'],
        ['a negative lookahead', '^(?!admin).+$'],
        ['a backreference', '^(a+)\\1$'],
        ['a named backreference', '^(?<q>[\'"]).*\\k<q>$'],
        ['a u pattern that may start anywhere', '\\p{L}+$'],
        ['a u pattern with a branch that may start anywhere', '^\\p{L}$|\\p{N}+$'],
        ['a u pattern with two endless repetitions', '^\\p{L}+\\p{N}*$'],
        ['a u pattern with an endless repetition of a repetition', '^(?:\\p{L}+ ?)+$'],
        ['a u pattern with two wide repetitions', '^\\p{L}{1,200}\\p{L}{1,200}$'],
        ['a u pattern with a chain of optional pieces', `^${'\\p{L}?'.repeat(9)}$`],
        ['a u pattern that redoes long work at each place', '^\\p{L}+a{600}b{600}$'],
        ['a quantified group of quantifiers the linear engine cannot repeat', '^(a{1,100})+$'],
        ['a quantified alternation the linear engine cannot repeat', '^(a|aa){1,40}$'],
        ['a group that repeats inside an optional one, repeated', '^((a+)?b){1,40}$'],
    ])('leaves out %s', (_name, pattern) => {
        expect(uncheckedPattern(pattern)).toBe(true);
    });

    it.each([
        ['a u pattern anchored with one endless repetition', '^\\p{L}+$'],
        ['a name with accents', "^\\p{L}[\\p{L} .'-]{0,99}$"],
        ['a u pattern with an optional piece before its repetition', '^\\p{Lu}?\\p{Ll}+$'],
        ['a u pattern with a few branches around its repetition', '^(?:a|b)\\p{L}+(?:c|d)?$'],
        ['a u pattern with one wide repetition', '^\\p{L}{1,255}$'],
        ['a u pattern whose group is repeated and holds no choice', '^(?:\\p{L}\\p{N})+$'],
        ['a nested quantifier the linear engine takes over', '^(a+)+$'],
        ['a long repetition of one thing', '^.{1,255}$'],
        ['a lookbehind', '(?<=@)[a-z]+'],
        ['an optional group of quantifiers', '^(\\+[0-9]{1,3})?[0-9]{1,200}$'],
        ['a lookahead written inside a class', '^[(?=]{1,300}$'],
        ['an escaped digit inside a class', '^[\\x31-\\x39]{1,300}$'],
        ['a brace that is no quantifier', '^a\\{{1,300}$'],
        ['a plain pattern', '^[0-9a-f]{8}-[0-9a-f]{4}$'],
        ['a pattern that is no regex at all', '^(a'],
        ['a risky pattern that is no regex at all', '^(a+)+)$'],
    ])('checks %s', (_name, pattern) => {
        expect(uncheckedPattern(pattern)).toBe(false);
    });
});

describe('the patterns of property names the checker leaves out', () => {
    it('leaves out one built to backtrack that no engine reads in time', () => {
        expect(uncheckedName('^(a|aa){1,40}$')).toBe(true);
        expect(uncheckedName('^(\\p{L}+)+$')).toBe(true);
    });

    it('keeps one that only needs u, and one the linear engine reads', () => {
        expect(uncheckedName('^\\p{L}+$')).toBe(false);
        expect(uncheckedName('^(a+)+$')).toBe(false);
    });
});

describe('the regex property names are read with', () => {
    /** With `u`, a pattern built to backtrack never reaches the linear engine. */
    it('reads without u a pattern that does not need it', () => {
        expect(nameRegex('^(a+)+$')?.flags).toBe('');
        expect(nameRegex('^\\p{L}+$')?.flags).toBe('u');
        expect(nameRegex('\\p{L}+')?.flags).toBe('u');
    });

    it('gives none for a text that is no regex, or for a pattern the checker leaves out', () => {
        expect(nameRegex('(')).toBeNull();
        expect(nameRegex('^(a|aa){1,40}$')).toBeNull();
        expect(nameRegex('^(\\p{L}+)+$')).toBeNull();
    });
});
