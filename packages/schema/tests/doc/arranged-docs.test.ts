import { describe, expect, it } from 'vitest';

import { arrangedDocs } from '../../src/index.js';

const ENTRIES = [
    { key: 'z.md', title: 'Beta' },
    { key: 'guias', title: 'Guías' },
    { key: 'a.md', title: 'Zeta' },
    { key: 'b.md', title: 'Alfa' },
];

function keys(order: string[]): string[] {
    return arrangedDocs(order, ENTRIES).map((entry) => entry.key);
}

describe('the order a level of docs reads in', () => {
    it('is by title when nobody ordered it', () => {
        expect(keys([])).toEqual(['b.md', 'z.md', 'guias', 'a.md']);
    });

    it('keeps what the saved order names and sends the rest after it, by title', () => {
        expect(keys(['a.md', 'gone.md', 'guias', 'a.md'])).toEqual([
            'a.md',
            'guias',
            'b.md',
            'z.md',
        ]);
    });
});
