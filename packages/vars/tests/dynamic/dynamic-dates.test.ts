import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    dynamicDateFuture,
    dynamicDatePast,
    dynamicDateRecent,
} from '../../src/dynamic/dynamic-dates.js';

const NOW = '2026-03-10T12:00:00.000Z';
const DAY = 86_400_000;

afterEach(() => {
    vi.useRealTimers();
});

function daysFromNow(text: string): number {
    return (Date.parse(text) - Date.parse(NOW)) / DAY;
}

describe('made-up dates', () => {
    it('fall each on its side of now', () => {
        vi.useFakeTimers({ now: new Date(NOW) });

        for (let attempt = 0; attempt < 200; attempt += 1) {
            expect(daysFromNow(dynamicDatePast())).toBeLessThanOrEqual(-30);
            expect(daysFromNow(dynamicDatePast())).toBeGreaterThanOrEqual(-1095);
            expect(daysFromNow(dynamicDateFuture())).toBeGreaterThanOrEqual(1);
            expect(daysFromNow(dynamicDateFuture())).toBeLessThanOrEqual(730);
            expect(daysFromNow(dynamicDateRecent())).toBeLessThanOrEqual(0);
            expect(daysFromNow(dynamicDateRecent())).toBeGreaterThanOrEqual(-3);
        }
    });
});
