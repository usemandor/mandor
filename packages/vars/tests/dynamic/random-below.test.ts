import { afterEach, describe, expect, it, vi } from 'vitest';

import { pickOne, randomBelow, randomDigits } from '../../src/dynamic/random-below.js';

afterEach(() => {
    vi.restoreAllMocks();
});

/** Makes the runtime crypto answer one fixed unsigned 32-bit number, as the code reads it. */
function cryptoAnswers(value: number): void {
    vi.spyOn(globalThis.crypto, 'getRandomValues').mockImplementation(((buffer: Uint32Array) => {
        new DataView(buffer.buffer).setUint32(0, value);

        return buffer;
    }) as typeof globalThis.crypto.getRandomValues);
}

describe('a random whole number below a size', () => {
    it('reaches both ends of the range and never the size itself', () => {
        cryptoAnswers(0);

        expect(randomBelow(7)).toBe(0);
        cryptoAnswers(0xffffffff);
        expect(randomBelow(7)).toBe(6);
        expect(pickOne(['a', 'b', 'c'])).toBe('c');
    });

    it('refuses to pick from an empty list', () => {
        expect(() => pickOne([])).toThrow(RangeError);
    });

    it('fills every # of a pattern with a digit and leaves the rest', () => {
        cryptoAnswers(0xffffffff);

        expect(randomDigits('+44 ## #')).toBe('+44 99 9');
    });
});
