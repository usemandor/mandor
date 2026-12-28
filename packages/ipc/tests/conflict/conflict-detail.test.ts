import { describe, expect, it } from 'vitest';

import {
    conflictChangedPushSchema,
    conflictReadRequestSchema,
    conflictReadResultSchema,
} from '../../src/index.js';

const OPENED = {
    id: 'a',
    entity: { area: 'repo' },
    name: 'a',
    theirs: { author: 'Ana', at: '2026-10-07T10:40:00+02:00' },
    parts: [],
    units: [{ id: 'method', stamp: 'a1' }],
    result: [],
};

describe('a clash opened (conflict-detail)', () => {
    it('is asked for by the id of its row and the sides picked, and nothing else', () => {
        const request = { id: 'a', picks: { method: 'theirs' } };

        expect(conflictReadRequestSchema.parse(request)).toEqual(request);
        expect(conflictReadRequestSchema.safeParse({ id: 'a', path: '/etc' }).success).toBe(false);
        expect(conflictReadRequestSchema.safeParse({ id: '' }).success).toBe(false);
    });

    it('answers with the clash, who made each side and what there is to answer', () => {
        const answer = { ok: true, value: OPENED };

        expect(conflictReadResultSchema.parse(answer)).toEqual(answer);
    });

    it('pushes an empty message when the list changed (conflict-changed)', () => {
        expect(conflictChangedPushSchema.parse({})).toEqual({});
        expect(conflictChangedPushSchema.safeParse({ id: 'a' }).success).toBe(false);
    });
});
