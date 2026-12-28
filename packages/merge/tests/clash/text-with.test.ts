import { describe, expect, it } from 'vitest';

import { unitsOf } from '../../src/clash/clash-units.js';
import { textWith, type Picks } from '../../src/clash/text-with.js';
import { mergeFile } from '../../src/file/merge-file.js';

function written(path: string, sides: [string, string, string], picks: Picks): string | null {
    const [base, ours, theirs] = sides;
    const input = { path, base, ours, theirs };

    return textWith(input, unitsOf(mergeFile(input).conflicts), picks);
}

describe('the text a file has with the sides picked', () => {
    it('keeps what joined by itself and composes each clash of a text', () => {
        const sides: [string, string, string] = [
            'a\nb\nc\nd\ne\nf',
            'a\nB\nc\nD\ne\nf',
            'a\nx\nc\nd\ne\nF',
        ];

        expect(written('a.md', sides, {})).toBe('a\nB\nc\nD\ne\nF');
        expect(written('a.md', sides, { '#0': 'both' })).toBe('a\nB\nx\nc\nD\ne\nF');
    });

    it('keeps the side picked of a value, ours where both is asked of one', () => {
        const sides: [string, string, string] = ['name: a\n', 'name: b\n', 'name: c\n'];

        expect(written('a.yaml', sides, { name: 'theirs' })).toBe('name: c\n');
        expect(written('a.yaml', sides, { name: 'both' })).toBe('name: b\n');
    });
});
