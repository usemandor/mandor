import { describe, expect, it } from 'vitest';

import { withinBytes } from '../../src/index.js';

describe('withinBytes', () => {
    it('leaves a name that fits as it is', () => {
        expect(withinBytes('pedidos-', 8)).toBe('pedidos-');
        expect(withinBytes('', 0)).toBe('');
    });

    it('counts the bytes of a letter, not the letter', () => {
        expect(withinBytes('日本語', 8)).toBe('日本');
        expect(withinBytes('日本語', 9)).toBe('日本語');
        expect(withinBytes('😀😀', 7)).toBe('😀');
    });

    it('drops the separator a cut leaves at the end', () => {
        expect(withinBytes('pedidos--de-hoy', 9)).toBe('pedidos');
    });
});
