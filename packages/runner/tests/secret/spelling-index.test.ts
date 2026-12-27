import { REDACTED } from '@mandor/vars';
import { describe, expect, it } from 'vitest';

import { hideSpellings, spellsText } from '../../src/secret/hide-spellings.js';
import {
    createSpellingIndex,
    FEW_SPELLINGS,
    type SpellingIndex,
} from '../../src/secret/spelling-index.js';

function indexOf(...spellings: string[]): SpellingIndex {
    const index = createSpellingIndex();

    for (const spelling of spellings) {
        index.add(spelling);
    }

    return index;
}

describe('the index of the spellings to hide', () => {
    it('gives where the longest spelling starting at a place ends', () => {
        const { longest } = indexOf('abcdefghij', 'abcd', 'abcXYZ').reach();

        expect(longest('..abcdefghij..', 2)).toBe(12);
        expect(longest('abcdefgZZ', 0)).toBe(4);
        expect(longest('abcXYZ', 0)).toBe(6);
        expect(longest('abcQ', 0)).toBe(-1);
        expect(longest('abc', 0)).toBe(-1);
    });

    it('reaches only what it held when the reach was taken', () => {
        const index = indexOf('first');
        const before = index.reach();

        index.add('fir');
        index.add('first-and-more');
        index.add('first');

        expect(before.longest('first-and-more', 0)).toBe(5);
        expect(before.longest('fir', 0)).toBe(-1);
        expect(index.reach().longest('first-and-more', 0)).toBe(14);
        expect(index.size).toBe(3);
    });
});

describe('the hiding of what an index reaches', () => {
    const reach = indexOf('secret', 'retry', 'ecr').reach();

    it('marks once what overlaps and apart what only touches', () => {
        expect(hideSpellings(reach, 'a secretry b')).toBe(`a ${REDACTED} b`);
        expect(hideSpellings(reach, 'secretsecret')).toBe(`${REDACTED}${REDACTED}`);
        expect(hideSpellings(reach, 'nothing')).toBe('nothing');
    });

    it('says whether a text spells any of them', () => {
        expect(spellsText(reach, 'xx ecr')).toBe(true);
        expect(spellsText(reach, 'xx')).toBe(false);
    });

    it('hides the same with the spellings one by one and past them, by the index', () => {
        const others = Array.from(
            { length: FEW_SPELLINGS },
            (_unused, at) => `other-${String(at)}`,
        );
        const many = indexOf('secret', 'retry', 'ecr', ...others).reach();

        expect(reach.few).toEqual(['secret', 'retry', 'ecr']);
        expect(many.few).toBeUndefined();

        for (const text of ['a secretry b', 'xx ecr', 'nothing', '', 'secretsecret']) {
            expect(spellsText(many, text)).toBe(spellsText(reach, text));
            expect(hideSpellings(many, text)).toBe(hideSpellings(reach, text));
        }
    });
});
