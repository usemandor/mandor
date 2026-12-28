import { describe, expect, it } from 'vitest';

import { keptOf, textOfKept } from '../../src/repo/kept-text.js';

/** How many bytes the kept form holds, or characters when it is the text itself. */
function sizeOf(kept: ReturnType<typeof keptOf>): number {
    return kept?.length ?? 0;
}

const LARGE = '    - key: cabecera\n      value: "áéí 🙂 un valor"\n'.repeat(2000);

describe('the form a text of the window is kept in', () => {
    it('keeps a large text in a fraction of its size and gives it back the same', () => {
        const kept = keptOf(LARGE);

        expect(sizeOf(kept)).toBeLessThan(LARGE.length / 10);
        expect(textOfKept(kept)).toBe(LARGE);
    });

    it('keeps a small text as it is, and `null` for a file that is not there', () => {
        expect(keptOf('name: Pagos\n')).toBe('name: Pagos\n');
        expect(keptOf(null)).toBeNull();
        expect(textOfKept(null)).toBeNull();
    });

    /** Half a surrogate pair does not survive UTF-8: that text stays as it came. */
    it('keeps as it is a large text that bytes would not give back', () => {
        const half = `${LARGE}\uD800`;

        expect(keptOf(half)).toBe(half);
        expect(textOfKept(keptOf(half))).toBe(half);
    });
});
