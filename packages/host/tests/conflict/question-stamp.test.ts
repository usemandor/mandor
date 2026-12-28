import { describe, expect, it } from 'vitest';

import { questionStamp, standingPicks } from '../../src/conflict/question-stamp.js';

const ASKED = { id: 'url', asks: '/a /b /c' };
const RETYPED = { id: 'url', asks: '/a /d /c' };
const PICKS = { url: 'theirs' } as const;

describe('what a question asked (question-stamp)', () => {
    it('is the same while its sides are, and another once one of them is', () => {
        expect(questionStamp('/a /b /c')).toBe(questionStamp(ASKED.asks));
        expect(questionStamp(RETYPED.asks)).not.toBe(questionStamp(ASKED.asks));
    });

    it('keeps the sides picked over the questions as they are now, and no other', () => {
        const seen = { url: questionStamp(ASKED.asks) };

        expect(standingPicks([ASKED], PICKS, seen)).toEqual(PICKS);
        expect(standingPicks([RETYPED], PICKS, seen)).toEqual({});
        expect(standingPicks([ASKED], PICKS, {})).toEqual({});
        expect(standingPicks([], PICKS, seen)).toEqual({});
    });
});
