import { describe, expect, it } from 'vitest';

import { plainSlug } from '../../src/dynamic/plain-slug.js';

describe('a name as an email or a host takes it', () => {
    it('loses accents and capitals, writes out the letters that do not split, joins words', () => {
        expect(plainSlug('Lucía Muñoz')).toBe('lucia-munoz');
        expect(plainSlug('Søren')).toBe('soren');
        expect(plainSlug('Æsa Groß')).toBe('aesa-gross');
        expect(plainSlug("O'Brien & Co.")).toBe('obrien--co');
    });
});
