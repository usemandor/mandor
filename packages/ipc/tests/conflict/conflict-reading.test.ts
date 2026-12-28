import { describe, expect, it } from 'vitest';

import {
    conflictPartSchema,
    conflictPickSchema,
    conflictResultPartSchema,
} from '../../src/conflict/conflict-reading.js';

const LINE = { text: 'PUT /login', mark: [0, 3] };

describe('a file in conflict as it crosses (conflict-reading)', () => {
    it('carries lines both sides keep and places to pick a side', () => {
        const part = {
            name: 'url',
            rows: [
                { line: { text: 'a' }, merged: true },
                { units: ['method'], ours: [LINE], theirs: [], canBoth: false },
            ],
        };

        expect(conflictPartSchema.parse(part)).toEqual(part);
    });

    it('marks a secret line and takes nothing else about it', () => {
        const part = { name: 'variables', lines: [{ text: 'token', secret: true }] };

        expect(conflictResultPartSchema.parse(part)).toEqual(part);
        expect(
            conflictResultPartSchema.safeParse({
                ...part,
                lines: [{ text: 'token', value: 'x' }],
            }).success,
        ).toBe(false);
    });

    it('picks one side, the other or both', () => {
        expect(conflictPickSchema.safeParse('both').success).toBe(true);
        expect(conflictPickSchema.safeParse('base').success).toBe(false);
    });
});
