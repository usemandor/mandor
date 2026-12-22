import { describe, expect, it } from 'vitest';

import {
    childrenOf,
    markdownTreeOf,
    nodesFrom,
    ofType,
} from '../../src/markdown/markdown-tree.js';

describe('a text as Markdown reads it', () => {
    it('is each node and what it holds, in the order they are written', () => {
        const nodes = nodesFrom(markdownTreeOf('# Uno\n\n> *dos*'));

        expect(nodes.map(({ type }) => type)).toEqual([
            'root',
            'heading',
            'text',
            'blockquote',
            'paragraph',
            'emphasis',
            'text',
        ]);
        expect(ofType(nodes, 'heading').map(({ depth }) => depth)).toEqual([1]);
        expect(ofType(nodes, 'text').flatMap(childrenOf)).toEqual([]);
    });

    /** Read without footnotes, this note is a paragraph and a block of code. */
    it('knows a footnote and all it holds', () => {
        const [, note] = markdownTreeOf('Uno[^1].\n\n[^1]: Nota larga.\n\n    Sigue.').children;

        expect(note).toMatchObject({
            type: 'footnoteDefinition',
            children: [{ type: 'paragraph' }, { type: 'paragraph' }],
        });
    });
});
