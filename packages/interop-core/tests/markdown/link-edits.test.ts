import { describe, expect, it } from 'vitest';

import { linkEdits } from '../../src/markdown/link-edits.js';
import { edited } from '../../src/markdown/markdown-edits.js';
import { markdownTreeOf } from '../../src/markdown/markdown-tree.js';

function own(text: string): string {
    return edited(text, linkEdits(markdownTreeOf(text), text));
}

describe('a text whose links are its own', () => {
    it('writes each reference where it is used, also in a list or a footnote', () => {
        expect(own('Ve [a]\n- [a]: https://a.test')).toBe('Ve [a](<https://a.test>)\n');
        expect(own('Ve[^1].\n\n[^1]: En [a].\n\n[a]: https://a.test')).toBe(
            'Ve[^1].\n\n[^1]: En [a](<https://a.test>).\n\n',
        );
    });

    it('leaves a link of the web, and one in a block of code, as they are written', () => {
        const text = '[web](https://a.test) `[x](mandor://o/x)`';

        expect(own(text)).toBe(text);
    });

    it('keeps the words of a link of Mandor and loses its address', () => {
        expect(own('Usa [**crear**](mandor://o/x).')).toBe('Usa **crear**.');
        expect(own('Usa [crear][c].\n\n[c]: MANDOR://o/x')).toBe('Usa crear.\n\n');
        expect(own('Usa <mandor://o/x>.')).toBe('Usa .');
    });

    it('keeps the words of a picture of Mandor and loses its address', () => {
        expect(own('Va ![el [mapa]](mandor://o/m) y ![](mandor://o/n).')).toBe(
            'Va el \\[mapa\\] y .',
        );
        expect(own('Va ![el mapa][m].\n\n[m]: mandor://o/m')).toBe('Va el mapa.\n\n');
    });
});
