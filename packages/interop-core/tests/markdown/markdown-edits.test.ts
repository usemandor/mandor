import type { Nodes, Parents } from 'mdast';
import { describe, expect, it } from 'vitest';

import { edited, removed, spanOf, wordsSpanOf } from '../../src/markdown/markdown-edits.js';
import { markdownTreeOf } from '../../src/markdown/markdown-tree.js';

function firstOf(text: string): Parents {
    const [first] = markdownTreeOf(text).children;

    if (first === undefined || !('children' in first)) {
        throw new Error('nothing to read');
    }

    return first;
}

describe('editing a text by its stretches', () => {
    it('cuts each edit in its place, whatever their order, and leaves the rest as written', () => {
        expect(
            edited('uno  dos tres', [
                { start: 9, end: 13, text: '3' },
                { start: 0, end: 0, text: '> ' },
                { start: 0, end: 3, text: '1' },
            ]),
        ).toBe('> 1  dos 3');
    });

    it('drops an edit inside a stretch another replaced', () => {
        expect(
            edited('uno dos tres', [
                { start: 0, end: 7, text: '' },
                { start: 4, end: 7, text: '2' },
                { start: 7, end: 7, text: ',' },
            ]),
        ).toBe(', tres');
    });
});

describe('where a node is', () => {
    it('is told by its ends, and by those of its words', () => {
        const heading = firstOf('# *Uno* dos #');

        expect(spanOf(heading)).toEqual({ start: 0, end: 13 });
        expect(wordsSpanOf(heading)).toEqual({ start: 2, end: 11 });
        expect(removed(heading)).toEqual({ start: 0, end: 13, text: '' });
    });

    it('is its very end for the words of one without any', () => {
        expect(wordsSpanOf(firstOf('##'))).toEqual({ start: 2, end: 2 });
    });

    it('is not guessed for a node that was never read from a text', () => {
        const made: Nodes = { type: 'text', value: 'uno' };

        expect(() => spanOf(made)).toThrow();
    });
});
