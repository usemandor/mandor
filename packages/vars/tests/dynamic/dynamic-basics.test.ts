import { describe, expect, it } from 'vitest';

import {
    dynamicAlphaNumeric,
    dynamicBoolean,
    dynamicHexColor,
    dynamicPrice,
} from '../../src/dynamic/dynamic-basics.js';

describe('made-up flags, colours, characters and prices', () => {
    it('are written as a server reads them', () => {
        for (let attempt = 0; attempt < 300; attempt += 1) {
            const price = dynamicPrice();

            expect(dynamicBoolean()).toMatch(/^(true|false)$/u);
            expect(dynamicHexColor()).toMatch(/^#[0-9a-f]{6}$/u);
            expect(dynamicAlphaNumeric()).toMatch(/^[a-z0-9]$/u);
            expect(price).toMatch(/^\d+\.\d{2}$/u);
            expect(Number(price)).toBeGreaterThanOrEqual(4.99);
            expect(Number(price)).toBeLessThanOrEqual(999.99);
        }
    });
});
