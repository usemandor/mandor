import { describe, expect, it } from 'vitest';

import { kindOf, PIECES } from '../../src/compile-schema/pattern-pieces.js';

describe('the pieces of a pattern', () => {
    it('takes a class and an escape whole, so nothing inside them counts', () => {
        const pieces = [...'^[(|+]\\((?:a)??'.matchAll(PIECES)].map(([piece]) => [
            piece,
            kindOf(piece),
        ]);

        expect(pieces).toEqual([
            ['^', 'atom'],
            ['[(|+]', 'atom'],
            ['\\(', 'atom'],
            ['(?:', 'open'],
            ['a', 'atom'],
            [')', 'close'],
            ['??', 'optional'],
        ]);
    });
});
