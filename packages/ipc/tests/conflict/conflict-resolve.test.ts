import { describe, expect, it } from 'vitest';

import { conflictResolveRequestSchema } from '../../src/index.js';

describe('closing a clash (conflict-resolve)', () => {
    it('is resolved with the id of the clash and a side for each thing it asks', () => {
        const request = {
            id: 'abc',
            picks: { 'headers/Accept#1': 'ours', 'body/content#0': 'both' },
            seen: { 'headers/Accept#1': 'a1', 'body/content#0': 'b2' },
        };

        expect(conflictResolveRequestSchema.parse(request)).toEqual(request);
        expect(conflictResolveRequestSchema.safeParse({ ...request, path: '/etc' }).success).toBe(
            false,
        );
        expect(
            conflictResolveRequestSchema.safeParse({ id: '', picks: {}, seen: {} }).success,
        ).toBe(false);
        // Without what each pick was made over, main cannot tell an old pick from a new one.
        expect(conflictResolveRequestSchema.safeParse({ id: 'abc', picks: {} }).success).toBe(
            false,
        );
    });

    it('takes a side, never a text', () => {
        const request = { id: 'abc', picks: { method: { text: 'x' } }, seen: {} };

        expect(conflictResolveRequestSchema.safeParse(request).success).toBe(false);
    });
});
