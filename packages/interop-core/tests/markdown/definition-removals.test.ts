import { describe, expect, it } from 'vitest';

import { definitionRemovals } from '../../src/markdown/definition-removals.js';
import { edited } from '../../src/markdown/markdown-edits.js';
import { markdownTreeOf } from '../../src/markdown/markdown-tree.js';

function without(text: string): string {
    return edited(text, definitionRemovals(markdownTreeOf(text)));
}

describe('taking the definitions of the links out of a text', () => {
    it('leaves what is around them as it is written', () => {
        expect(without('Uno\n\n[a]: x\n\nDos')).toBe('Uno\n\n\n\nDos');
        expect(without('Uno\n\n- [x] tres')).toBe('Uno\n\n- [x] tres');
    });

    /** `-` alone below a paragraph is the line of a heading. */
    it.each([
        ['Uno\n- [a]: x', 'Uno\n'],
        ['Uno\n> [a]: x', 'Uno\n'],
        ['Uno\n- > [a]: x\n  > [b]: y', 'Uno\n'],
        ['- [a]: x\n- dos', '- dos'],
        ['- uno\n- [a]: x', '- uno\n'],
    ])('takes with them a quote or a list of nothing else: %j', (text, expected) => {
        expect(without(text)).toBe(expected);
    });

    it('puts what follows next to the mark that opens it', () => {
        expect(without('Uno\n- [a]: x\n  [b]: y\n  dos')).toBe('Uno\n- dos');
        expect(without('> [a]: x\n> dos')).toBe('> dos');
    });

    it('keeps a footnote whose note was one', () => {
        expect(without('Uno[^1].\n\n[^1]: [a]: x')).toBe('Uno[^1].\n\n[^1]: ');
    });
});
