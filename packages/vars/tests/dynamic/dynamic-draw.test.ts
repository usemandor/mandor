import { describe, expect, it } from 'vitest';

import { createDraw } from '../../src/dynamic/dynamic-draw.js';

describe('the draw of one send', () => {
    it('keeps one company, person and place, and the person works at that company', () => {
        const draw = createDraw();

        expect(draw.person()).toBe(draw.person());
        expect(draw.place()).toBe(draw.place());
        expect(draw.person().email.endsWith(`@${draw.company().domain}`)).toBe(true);
    });
});
