import { describe, expect, it } from 'vitest';

import { fitsFileName } from '../../src/index.js';

describe('fitsFileName', () => {
    it('takes a name of 255 bytes and no more', () => {
        expect(fitsFileName('a'.repeat(255))).toBe(true);
        expect(fitsFileName('a'.repeat(256))).toBe(false);
    });

    /** Linux counts bytes: a letter beyond ASCII takes two to four of them. */
    it('counts bytes, not letters', () => {
        expect(fitsFileName('日'.repeat(85))).toBe(true);
        expect(fitsFileName('日'.repeat(86))).toBe(false);
        expect(fitsFileName('ñ'.repeat(128))).toBe(false);
    });
});
