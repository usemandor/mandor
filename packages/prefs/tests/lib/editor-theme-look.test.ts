import { editorThemeOf } from '@mandor/ui';
import { describe, expect, it } from 'vitest';

import { themeDots, themeSample } from '../../src/lib/editor-theme-look.js';

const DRACULA = editorThemeOf('dark', 'dracula');

describe('how an editor theme looks in the settings', () => {
    it('shows four of its colors as dots', () => {
        expect(themeDots(DRACULA)).toEqual([
            DRACULA.keyword,
            DRACULA.string,
            DRACULA.number,
            DRACULA.fn,
        ]);
    });

    it('writes a few lines of a body and a script, each piece in the color of its role', () => {
        const lines = themeSample(DRACULA, { comment: 'Store order', name: 'Lamp' });
        const texts = lines.map((spans) => spans.map((span) => span.text).join(''));
        const colors = new Map(lines.flat().map((span) => [span.text, span.color]));

        expect(texts).toEqual([
            '{',
            '  // Store order',
            '  "name": "Lamp",',
            '  "price": 42.5',
            '}',
            'const body = mandor.json();',
        ]);
        expect(colors.get('"Lamp"')).toBe(DRACULA.string);
        expect(colors.get('const ')).toBe(DRACULA.storage);
        expect(colors.get('{')).toBe(DRACULA.brackets[0]);
    });
});
