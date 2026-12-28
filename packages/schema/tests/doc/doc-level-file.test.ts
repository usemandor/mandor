import { describe, expect, it } from 'vitest';

import { DOCS_ORDER_FILE, parseDocLevel } from '../../src/index.js';

describe('what a level of docs says of itself', () => {
    it('reads an empty file as no name and no order', () => {
        expect(DOCS_ORDER_FILE).toBe('docs.yaml');
        expect(parseDocLevel(null)).toEqual({ order: [] });
    });

    it('refuses an order that is not a list of names', () => {
        expect(() => parseDocLevel({ order: 'a.md' })).toThrow();
    });
});
