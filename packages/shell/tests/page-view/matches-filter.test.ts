import { describe, expect, it } from 'vitest';

import { matchesFilter } from '../../src/page-view/matches-filter.js';

describe('narrowing a page by what is typed', () => {
    it('finds a name without minding case or accents, either way round', () => {
        expect(matchesFilter('ORDENES', ['Órdenes'])).toBe(true);
        expect(matchesFilter('órd', ['ordenes'])).toBe(true);
        expect(matchesFilter('pagos', ['Órdenes'])).toBe(false);
    });

    it('looks in every text it is given, such as a name and an address', () => {
        expect(matchesFilter('gitlab', ['Equipo', 'https://gitlab.com/ejemplo'])).toBe(true);
    });

    it('lets everything through while nothing is typed', () => {
        expect(matchesFilter('  ', ['Equipo'])).toBe(true);
    });
});
