import { describe, expect, it } from 'vitest';

import { formatBytes } from '../src/format-bytes.js';

describe('a size in the language of the window', () => {
    it('counts bytes under a kilobyte, which is a thousand of them', () => {
        expect(formatBytes(0, 'en')).toBe('0 B');
        expect(formatBytes(999, 'en')).toBe('999 B');
    });

    it('steps up a unit every thousand, with one decimal', () => {
        expect(formatBytes(1000, 'en')).toBe('1.0 kB');
        expect(formatBytes(14_712, 'en')).toBe('14.7 kB');
        expect(formatBytes(2_500_000, 'en')).toBe('2.5 MB');
        expect(formatBytes(4_000_000_000, 'en')).toBe('4.0 GB');
    });

    it('writes the decimal mark of the language and keeps the unit symbol', () => {
        expect(formatBytes(3100, 'es')).toBe('3,1 kB');
    });
});
