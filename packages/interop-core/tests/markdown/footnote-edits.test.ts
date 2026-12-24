import { describe, expect, it } from 'vitest';

import { footnoteEdits } from '../../src/markdown/footnote-edits.js';
import { edited } from '../../src/markdown/markdown-edits.js';
import { markdownTreeOf } from '../../src/markdown/markdown-tree.js';

function named(text: string): string {
    return edited(text, footnoteEdits(markdownTreeOf(text), '3'));
}

describe('the footnotes of a text under names of its own', () => {
    it('renames each note and every mark that leads to it', () => {
        expect(named('Uno[^a] y dos[^a].\n\n  [^a]: Nota.')).toBe(
            'Uno[^3-a] y dos[^3-a].\n\n  [^3-a]: Nota.',
        );
    });

    it('leaves a mark without a note, and one in a block of code, which are text', () => {
        const text = 'Uno[^a] y `[^1]`.\n\n[^1]: Nota.';

        expect(named(text)).toBe('Uno[^a] y `[^1]`.\n\n[^3-1]: Nota.');
    });
});
