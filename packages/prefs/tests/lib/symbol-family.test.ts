import { describe, expect, it } from 'vitest';

import { isSymbolFamily } from '../../src/lib/symbol-family.js';

describe('a font of signs, told by its name', () => {
    it('knows the fonts of signs a machine carries', () => {
        for (const family of [
            'Wingdings 3',
            'Webdings',
            'Symbol',
            'Marlett',
            'Segoe MDL2 Assets',
            'Segoe Fluent Icons',
            'Zapf Dingbats',
            'Font Awesome 6 Free',
            'MT Extra',
        ]) {
            expect(isSymbolFamily(family), family).toBe(true);
        }
    });

    it('leaves a font of letters alone', () => {
        for (const family of ['Arial', 'Consolas', 'Iconsolata', 'Comic Sans MS', 'Segoe UI']) {
            expect(isSymbolFamily(family), family).toBe(false);
        }
    });
});
