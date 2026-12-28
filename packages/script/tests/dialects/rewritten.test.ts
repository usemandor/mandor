import { describe, expect, it } from 'vitest';

import { rewritten } from '../../src/dialects/rewritten.js';

describe('rewritten', () => {
    const edits = [
        { from: 2, text: 'XY', to: 3 },
        { from: 5, text: '+', to: 5 },
    ];

    it('writes each edit where it says, an insertion ahead of what follows', () => {
        expect(rewritten('abcdefg', edits)).toBe('abXYde+fg');
    });

    it('keeps what is inserted at the very end', () => {
        expect(rewritten('ab', [{ from: 2, text: ')', to: 2 }])).toBe('ab)');
    });

    it('gives a stretch in the offsets of the script as it came', () => {
        expect(rewritten('abcdefg', edits, { from: 1, to: 6 })).toBe('bXYde+f');
    });
});
