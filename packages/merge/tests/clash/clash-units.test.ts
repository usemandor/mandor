import { describe, expect, it } from 'vitest';

import { unitsOf } from '../../src/clash/clash-units.js';
import { mergeFile } from '../../src/file/merge-file.js';

function unitsFor(path: string, base: string, ours: string, theirs: string): string[] {
    return unitsOf(mergeFile({ path, base, ours, theirs }).conflicts).map((unit) => unit.id);
}

describe('what a person has to answer in a file', () => {
    it('counts each clash of a text on its own', () => {
        expect(unitsFor('a.md', 'a\nb\nc\nd\ne', 'a\nB\nc\nD\ne', 'a\nx\nc\ny\ne')).toEqual([
            '#0',
            '#1',
        ]);
    });

    it('keeps a text too long to match as one question', () => {
        const braces = Array.from({ length: 1100 }, () => '}').join('\n');

        expect(unitsFor('a.md', `a\n${braces}\nb`, `c\n${braces}\nd`, `e\n${braces}\nf`)).toEqual([
            '',
        ]);
    });

    it.each([
        ['one by one', 500, 500],
        ['as one question', 501, 1],
    ])('asks %s about a body with %i clashes', (_how, clashes, asked) => {
        const file = (value: string): string => {
            const lines = Array.from({ length: clashes }, (_, at) => {
                return `  ${value}${String(at)}\n  same ${String(at)}\n`;
            });

            return `name: a\ncontent: |\n${lines.join('')}`;
        };

        expect(unitsFor('a.yaml', file('a'), file('b'), file('c'))).toHaveLength(asked);
    });

    it('counts the clashes of a text that neither side had before', () => {
        const added = (text: string): string => `name: a\ndescription: |\n  ${text}\n  end\n`;

        expect(unitsFor('a.yaml', 'name: a\n', added('one'), added('uno'))).toEqual([
            'description#0',
        ]);
    });

    it('asks about a value once, whatever it holds', () => {
        expect(unitsFor('a.yaml', 'name: a\n', 'name: b\n', 'name: c\n')).toEqual(['name']);
    });
});
