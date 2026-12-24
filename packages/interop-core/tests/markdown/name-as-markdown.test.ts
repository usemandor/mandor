import { describe, expect, it } from 'vitest';

import { markdownTreeOf } from '../../src/markdown/markdown-tree.js';
import { nameAsMarkdown } from '../../src/markdown/name-as-markdown.js';

describe('a name written in Markdown', () => {
    it.each([
        ['Array<T> y *otros*', 'Array\\<T> y \\*otros\\*'],
        ['C #', 'C \\#'],
        ['Uno ###', 'Uno \\###'],
        ['#', '\\#'],
        ['_private_ y __init__.py', '\\_private\\_ y \\_\\_init\\_\\_.py'],
        ['~~old~~', '\\~\\~old\\~\\~'],
        ['A &amp; B &#35;', 'A \\&amp; B \\&#35;'],
        ['a\\b `c` [d]', 'a\\\\b \\`c\\` \\[d\\]'],
    ])('reads as the name it is: %j', (name, written) => {
        expect(nameAsMarkdown(name)).toBe(written);
        expect(markdownTreeOf(`# ${written}`).children).toMatchObject([
            { type: 'heading', children: [{ type: 'text', value: name }] },
        ]);
    });

    it('has no mark it does not need', () => {
        const name = 'Pagos: C# & snake_case (v1.2) a > b!';

        expect(nameAsMarkdown(name)).toBe(name);
    });
});
