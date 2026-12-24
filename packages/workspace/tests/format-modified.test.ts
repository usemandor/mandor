import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { formatModified } from '../src/lib/format-modified.js';

/** Local time: the column speaks of the day the user sees, not of the one in UTC. */
function at(local: string): string {
    return new Date(local).toISOString();
}

describe('the modified column of one workspace', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date(2026, 11, 24, 18, 0));
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('reads the time alone when it changed today', () => {
        expect(formatModified(at('2026-12-24T10:42'), 'es')).toBe('10:42');
        expect(formatModified(at('2026-12-24T10:42'), 'en')).toMatch(/^10:42\sAM$/u);
    });

    it('reads the day and the month, short, in the language of the window, this year', () => {
        expect(formatModified(at('2026-09-20T10:42'), 'en')).toBe('Sep 20');
        expect(formatModified(at('2026-09-20T10:42'), 'es')).toMatch(/^20 sept?$/u);
    });

    it('reads yesterday as a day, however few hours ago it was', () => {
        expect(formatModified(at('2026-12-23T23:59'), 'en')).toBe('Dec 23');
    });

    /** A year repeated in every row of the table says nothing the rows do not already share. */
    it('says the year only when it is not this one', () => {
        expect(formatModified(at('2025-12-24T10:42'), 'en')).toBe('Dec 24, 2025');
    });

    it('says nothing was ever touched with a dash, not a date that guesses', () => {
        expect(formatModified(null, 'en')).toBe('—');
    });
});
