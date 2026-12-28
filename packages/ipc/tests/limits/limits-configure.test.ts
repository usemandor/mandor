import { describe, expect, it } from 'vitest';

import { largestLimit, limitsConfigureRequestSchema } from '../../src/index.js';
import { limitValueSchema } from '../../src/limits/limit-value.js';

const SHIPPED = {
    importFileMb: 256,
    importBatchMb: 1024,
    importReadSeconds: 60,
    schemaMb: 16,
    searchFileMb: 1,
    searchResults: 500,
    compareMb: 2,
};

function takes(change: Record<string, unknown>): boolean {
    return limitsConfigureRequestSchema.safeParse({ ...SHIPPED, ...change }).success;
}

describe('the request of limits:configure', () => {
    it('takes the limits as the settings keep them', () => {
        expect(limitsConfigureRequestSchema.parse(SHIPPED)).toEqual(SHIPPED);
    });

    it('refuses what is not a whole number above zero', () => {
        expect(takes({ schemaMb: 0 })).toBe(false);
        expect(takes({ searchFileMb: -1 })).toBe(false);
        expect(takes({ searchResults: 1.5 })).toBe(false);
        expect(takes({ importFileMb: '256' })).toBe(false);
    });

    it('takes up to the largest option of each limit and no further', () => {
        expect(largestLimit('limits.schemaMb')).toBe(128);
        expect(limitValueSchema('limits.schemaMb').safeParse(128).success).toBe(true);
        expect(limitValueSchema('limits.schemaMb').safeParse(129).success).toBe(false);
        expect(takes({ importReadSeconds: 600 })).toBe(true);
        expect(takes({ importReadSeconds: 601 })).toBe(false);
    });

    it('refuses what it does not describe, and a set that lacks a limit', () => {
        expect(takes({ other: 1 })).toBe(false);
        expect(limitsConfigureRequestSchema.safeParse({ schemaMb: 16 }).success).toBe(false);
    });
});
