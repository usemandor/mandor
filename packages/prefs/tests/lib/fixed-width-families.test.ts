import { describe, expect, it, vi } from 'vitest';

import { fixedWidthFamilies, type MeasureText } from '../../src/lib/fixed-width-families.js';

const MONO = ['Consolas', 'Courier New'];

/** A measure where the mono families spend the same on every letter. */
const measure: MeasureText = (family, text) =>
    MONO.includes(family) || family === 'Wingdings' ? text.length : text.charCodeAt(0);

/** A clock where every family costs 5 ms. */
function slowClock(): () => number {
    let at = 0;

    return () => (at += 5);
}

describe('the families of fixed width', () => {
    it('are the ones that spend on an i what they spend on a W, symbols aside', async () => {
        const fixed = await fixedWidthFamilies(
            ['Arial', 'Consolas', 'Courier New', 'Wingdings'],
            () => true,
            { measure },
        );

        expect([...fixed]).toEqual(MONO);
    });

    it('tells what it has found each time it gives the window a turn', async () => {
        const heard = vi.fn(() => true);
        const fixed = await fixedWidthFamilies(
            ['Consolas', 'Arial', 'Bahnschrift', 'Courier New', 'Calibri', 'Candara'],
            heard,
            { measure, now: slowClock() },
        );

        expect(heard.mock.calls).toEqual([[new Set(['Consolas'])], [new Set(MONO)]]);
        expect([...fixed]).toEqual(MONO);
    });

    it('stops at the turn it is told to', async () => {
        const fixed = await fixedWidthFamilies(
            ['Consolas', 'Arial', 'Bahnschrift', 'Courier New'],
            () => false,
            { measure, now: slowClock() },
        );

        expect([...fixed]).toEqual(['Consolas']);
    });

    it('finds none where nothing can be drawn', async () => {
        const without = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext');

        Object.assign(HTMLCanvasElement.prototype, { getContext: () => null });

        await expect(fixedWidthFamilies(['Consolas'], () => true)).resolves.toEqual(new Set());

        Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', without ?? {});
    });
});
