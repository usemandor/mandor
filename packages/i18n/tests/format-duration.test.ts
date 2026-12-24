import { describe, expect, it } from 'vitest';

import { formatDuration } from '../src/format-duration.js';

describe('a duration in the language of the window', () => {
    it('reads milliseconds while they are under a second', () => {
        expect(formatDuration(0, 'en')).toBe('0 ms');
        expect(formatDuration(141.6, 'en')).toBe('142 ms');
        expect(formatDuration(999.4, 'en')).toBe('999 ms');
    });

    it('reads seconds from a second on, with one decimal', () => {
        expect(formatDuration(1000, 'en')).toBe('1.0 s');
        expect(formatDuration(12_340, 'en')).toBe('12.3 s');
        expect(formatDuration(12_340, 'es')).toBe('12,3 s');
    });

    it('drops the decimal that trails when asked to', () => {
        expect(formatDuration(5002, 'en', 0)).toBe('5 s');
        expect(formatDuration(2500, 'en', 0)).toBe('2.5 s');
    });
});
