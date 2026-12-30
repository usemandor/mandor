import { describe, expect, it, vi } from 'vitest';

import { calendarDayOf } from '../src/index.js';

const NOW = new Date(2026, 9, 2, 12);

describe('the day of a moment', () => {
    it('tells today and yesterday apart from the days before', () => {
        expect(calendarDayOf(new Date(2026, 9, 2, 0, 1), NOW, 'en').near).toBe('today');
        expect(calendarDayOf(new Date(2026, 9, 1, 23, 59), NOW, 'en').near).toBe('yesterday');
        expect(calendarDayOf(new Date(2026, 8, 30, 12), NOW, 'en').near).toBeNull();
    });

    it('gives two moments of one day the same start', () => {
        const early = calendarDayOf(new Date(2026, 9, 1, 1), NOW, 'en');
        const late = calendarDayOf(new Date(2026, 9, 1, 22), NOW, 'en');

        expect(early.start).toBe(late.start);
    });

    it('says the year only of another one', () => {
        expect(calendarDayOf(new Date(2026, 8, 2, 12), NOW, 'en').text).toBe('September 2');
        expect(calendarDayOf(new Date(2025, 8, 2, 12), NOW, 'es').text).toContain('2025');
    });

    it('builds the formatter of a language once, however many moments a list holds', () => {
        const built = vi.spyOn(Intl, 'DateTimeFormat');

        calendarDayOf(new Date(2026, 8, 2, 12), NOW, 'fi');
        calendarDayOf(new Date(2026, 8, 3, 12), NOW, 'fi');

        expect(built).toHaveBeenCalledTimes(1);
        built.mockRestore();
    });
});
