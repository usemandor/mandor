import { REDACTED } from '@mandor/vars';
import { describe, expect, it } from 'vitest';

import { hideSpellings, spellsText } from '../../src/secret/hide-spellings.js';
import { createSpellingIndex, type SpellingIndex } from '../../src/secret/spelling-index.js';

function indexOf(...spellings: string[]): SpellingIndex {
    const index = createSpellingIndex();

    for (const spelling of spellings) {
        index.add(spelling);
    }

    return index;
}

describe('the index of the spellings to hide', () => {
    it('gives where the longest spelling starting at a place ends', () => {
        const reach = indexOf('abcdefghij', 'abcd', 'abcXYZ').reach();

        expect(reach('..abcdefghij..', 2)).toBe(12);
        expect(reach('abcdefgZZ', 0)).toBe(4);
        expect(reach('abcXYZ', 0)).toBe(6);
        expect(reach('abcQ', 0)).toBe(-1);
        expect(reach('abc', 0)).toBe(-1);
    });

    it('reaches only what it held when the reach was taken', () => {
        const index = indexOf('first');
        const before = index.reach();

        index.add('fir');
        index.add('first-and-more');
        index.add('first');

        expect(before('first-and-more', 0)).toBe(5);
        expect(before('fir', 0)).toBe(-1);
        expect(index.reach()('first-and-more', 0)).toBe(14);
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
});
