import { describe, expect, it } from 'vitest';

import { questionStamp, standingChoices } from '../../src/conflict/question-stamp.js';

const QUESTION = {
    id: 'url',
    path: ['url'],
    shape: 'value',
    base: { value: '/a' },
    ours: { value: '/b' },
    theirs: { value: '/c' },
} as const;

const ASKED = { ...QUESTION, path: ['url'] };
const RETYPED = { ...ASKED, ours: { value: '/d' } };
const CHOICES = { url: { pick: 'theirs' } } as const;

describe('what a question asked (question-stamp)', () => {
    it('is the same while its sides are, and another once one of them is', () => {
        expect(questionStamp({ ...ASKED })).toBe(questionStamp(ASKED));
        expect(questionStamp(RETYPED)).not.toBe(questionStamp(ASKED));
    });

    it('keeps the answers given over the questions as they are now, and no other', () => {
        const seen = { url: questionStamp(ASKED) };

        expect(standingChoices([ASKED], CHOICES, seen)).toEqual(CHOICES);
        expect(standingChoices([RETYPED], CHOICES, seen)).toEqual({});
        expect(standingChoices([ASKED], CHOICES, {})).toEqual({});
        expect(standingChoices([], CHOICES, seen)).toEqual({});
    });
});
