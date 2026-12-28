import { describe, expect, it } from 'vitest';

import { emptyPathRow, withRowsOfPath } from '../../src/path/path-rows.js';

const ROW = { enabled: false, key: 'id', value: '7' };

describe('the rows of the params a url names', () => {
    it('starts a row on, with nothing in it', () => {
        expect(emptyPathRow('id')).toEqual({ enabled: true, key: 'id', value: '' });
    });

    it('adds an empty one for each `:name` with none, and takes no row away', () => {
        const gone = { enabled: true, key: 'gone', value: '' };

        expect(withRowsOfPath('/a/:id/:kind/:kind/{x}', [ROW, gone])).toEqual([
            ROW,
            gone,
            emptyPathRow('kind'),
        ]);
    });
});
