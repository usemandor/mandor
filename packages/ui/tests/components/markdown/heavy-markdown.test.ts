import { describe, expect, it } from 'vitest';

import { isTooHeavyToDraw } from '../../../src/components/markdown/heavy-markdown.js';

describe('a text too heavy to draw as markdown', () => {
    it('draws a doc as long and as nested as people write them', () => {
        const nested = ['- one', '  - two', '    - three', '> quote', '> > inside'].join('\n');

        expect(isTooHeavyToDraw(nested.repeat(1_000))).toBe(false);
    });

    it('is a text past what the parser reads at once', () => {
        expect(isTooHeavyToDraw('a'.repeat(256 * 1024 + 1))).toBe(true);
    });

    it('is a text that nests deeper than any doc means to', () => {
        expect(isTooHeavyToDraw(`intro\n${'>'.repeat(129)} quote`)).toBe(true);
        expect(isTooHeavyToDraw(`intro\n${' '.repeat(200)}- item`)).toBe(true);
    });
});

/** The text of `unit` said over and over, up to `length` characters. */
function filled(unit: string, length: number): string {
    return unit.repeat(Math.ceil(length / unit.length)).slice(0, length);
}

const SIZE = 64 * 1024;

describe('a text whose marks cost too much to pair', () => {
    /** Each measured with the parser, gfm and the filter: seconds, or a stack that runs out. */
    it.each([
        ['emphasis that opens with one mark and closes with another', filled('*a_ ', 16 * 1024)],
        ['emphasis nested past the stack', `${'*'.repeat(8192)}a${'*'.repeat(8192)}`],
        ['links that never close', filled('[a](', SIZE)],
        ['labels one after another', filled('[a]', SIZE)],
        ['rows of a table that has no rule', filled('| *a_ *a_\n', SIZE)],
        ['fences that are none', `\`\`\` \`\n${filled('*a_ ', 16 * 1024)}`],
        ['a quote left with its fence open', `> ~~~\n\n${filled('*a_ ', 16 * 1024)}`],
    ])('shows as written %s', (_case, text) => {
        expect(isTooHeavyToDraw(text)).toBe(true);
    });

    it.each([
        [
            'prose',
            'A paragraph with **bold**, *emphasis*, `a_name` and a [link](http://a.test/x_y).\nAnd a second line with some_name and 2*3*4 sums [1].\n\n',
        ],
        ['a list', '- item with **bold**, *em*, `code` and a [link](http://a.test/a_b)\n'],
        ['a quote', '> A quoted line with **bold** and a [link](http://a.test).\n>\n'],
        ['code', '```json\n{ "a_list": [["*", "_"], ["~"]] }\n```\n'],
    ])('draws 64 KB of %s', (_case, unit) => {
        expect(isTooHeavyToDraw(filled(unit, SIZE))).toBe(false);
    });

    it('draws 64 KB of a table', () => {
        const row = '| **bold** and [a link](http://a.test/x_y) | `code_span` | _em_ text |\n';

        expect(isTooHeavyToDraw(`| a | b | c |\n|---|---|---|\n${filled(row, SIZE)}`)).toBe(false);
    });
});
