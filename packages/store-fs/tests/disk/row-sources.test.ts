import { describe, expect, it } from 'vitest';

import { rowSources } from '../../src/disk/row-sources.js';

describe('which old row each row of a list is written over', () => {
    it('takes the row that says the same wherever it stands now', () => {
        expect(rowSources(['a', 'b', 'c'], ['c', 'a'])).toEqual([2, 0]);
    });

    it('takes the row of the same id, name or key when what it holds changed', () => {
        const old = [{ id: '1' }, { name: 'dos' }, { key: 'tres' }];
        const wanted = [
            { key: 'tres', value: 'x' },
            { name: 'dos', value: 'x' },
            { id: '1', v: 1 },
        ];

        expect(rowSources(old, wanted)).toEqual([2, 1, 0]);
    });

    it('takes the row in the same place only when none was added or taken out', () => {
        expect(rowSources([{ key: 'a' }], [{ key: 'b' }])).toEqual([0]);
        expect(rowSources([{ key: 'a' }], [{ key: 'b' }, { key: 'c' }])).toEqual([
            undefined,
            undefined,
        ]);
    });

    it('never gives one old row to two', () => {
        expect(rowSources(['a'], ['a', 'a'])).toEqual([0, undefined]);
    });
});
