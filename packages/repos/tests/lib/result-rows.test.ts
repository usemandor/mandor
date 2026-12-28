import { describe, expect, it } from 'vitest';

import { matchesResult, plainRows } from '../../src/lib/result-rows.js';
import { detailOf } from '../support/conflict-fixtures.js';

describe('what will be written against what the blocks keep (result-rows)', () => {
    it('matches when the blocks say line for line the result', () => {
        expect(matchesResult(detailOf(), {})).toBe(true);
        expect(matchesResult(detailOf(), { url: 'theirs' })).toBe(false);
    });

    it('tells a secret line from a plain one of the same name', () => {
        const detail = detailOf({
            parts: [{ name: 'variables', rows: [{ line: { text: 'token', secret: true } }] }],
            result: [{ name: 'variables', lines: [{ text: 'token' }] }],
        });

        expect(matchesResult(detail, {})).toBe(false);
    });

    it('numbers each part of the bare result from one', () => {
        expect(plainRows(detailOf().result)).toMatchObject([
            { kind: 'part', name: 'url' },
            { kind: 'line', at: 1 },
            { kind: 'part', name: 'headers' },
            { kind: 'line', at: 1 },
        ]);
    });
});
