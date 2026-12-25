import { describe, expect, it } from 'vitest';

import { pointerOf } from '../../../src/asyncapi/export/pointer-of.js';

describe('a name inside a pointer', () => {
    it('escapes the two characters a pointer reads as its own', () => {
        expect(pointerOf('pedidos/entrantes')).toBe('pedidos~1entrantes');
        expect(pointerOf('a~1b')).toBe('a~01b');
    });

    it('leaves any other character alone', () => {
        expect(pointerOf('Aviso nº 1 #ya?')).toBe('Aviso nº 1 #ya?');
    });
});
