import { describe, expect, it } from 'vitest';

import { clashesOf, drawnParts, keptBy, missingIn, pickOf } from '../../src/lib/clashes.js';
import { clash, detailOf, line } from '../support/conflict-fixtures.js';

describe('the places of a file where a side has to be picked (clashes)', () => {
    it('keeps the lines of the side picked, or one after the other', () => {
        const place = clash(['body'], ['a'], ['b'], true);

        expect(keptBy(place, 'ours')).toEqual([{ text: 'a' }]);
        expect(keptBy(place, 'theirs')).toEqual([{ text: 'b' }]);
        expect(keptBy(place, 'both')).toEqual([{ text: 'a' }, { text: 'b' }]);
    });

    it('counts a place as picked only when every unit of it has the same pick', () => {
        expect(pickOf(['a', 'b'], { a: 'ours' })).toBeUndefined();
        expect(pickOf(['a', 'b'], { a: 'ours', b: 'theirs' })).toBeUndefined();
        expect(pickOf(['a', 'b'], { a: 'theirs', b: 'theirs' })).toBe('theirs');
    });

    it('counts the places still waiting', () => {
        expect(missingIn(detailOf(), {})).toBe(1);
        expect(missingIn(detailOf(), { url: 'ours' })).toBe(0);
        expect(clashesOf(detailOf())).toHaveLength(1);
    });

    it('makes a deleted file one place, empty on the side that deleted it', () => {
        const gone = detailOf({
            gone: 'theirs',
            parts: [{ name: 'url', rows: [line('/v2')] }],
            units: [{ id: 'file', stamp: 's1' }],
        });

        expect(drawnParts(gone)).toEqual([
            {
                name: 'file',
                rows: [{ units: ['file'], ours: [{ text: '/v2' }], theirs: [], canBoth: false }],
            },
        ]);
        expect(clashesOf({ ...gone, gone: 'ours' })[0]?.ours).toEqual([]);
    });
});
