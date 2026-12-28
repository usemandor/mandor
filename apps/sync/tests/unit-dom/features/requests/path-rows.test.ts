import { describe, expect, it } from 'vitest';

import {
    shownPathRows,
    withPathValue,
    writtenPathRows,
} from '../../../../src/renderer/features/requests/lib/path-rows.js';

const ID = { enabled: true, key: 'id', value: '7' };
const ORPHAN = { enabled: true, key: 'old', value: 'kept' };
const EMPTY = { enabled: true, key: 'gone', value: '' };

describe('the rows of the path table', () => {
    it('has one per name of the url, in its order, then the ones with a value it lost', () => {
        expect(shownPathRows('/a/:kind/:id', [ORPHAN, EMPTY, ID])).toEqual([
            { enabled: true, key: 'kind', value: '' },
            ID,
            ORPHAN,
        ]);
        expect(shownPathRows('/a', [EMPTY])).toEqual([]);
    });

    it('writes back what the table holds, and keeps the rows it never showed', () => {
        const second = { ...ID, value: 'second' };
        const shown = shownPathRows('/a/:id', [ID, second]);

        expect(writtenPathRows('/a/:id', [ID, second], shown)).toEqual([ID, second]);
    });

    it('lets go of a lost name once its value is emptied', () => {
        expect(writtenPathRows('/a/:id', [ID, ORPHAN], [ID, { ...ORPHAN, value: '' }])).toEqual([
            ID,
        ]);
    });

    it('switches on a row whose value is written, for the table has no switch', () => {
        const off = { ...ID, enabled: false };

        expect(writtenPathRows('/a/:id', [off], [off])).toEqual([off]);
        expect(writtenPathRows('/a/:id', [off], [{ ...off, value: '8' }])).toEqual([
            { ...ID, value: '8' },
        ]);
    });

    it('writes the value of one name, over its first row or as a row of its own', () => {
        expect(withPathValue([{ ...ID, enabled: false }], 'id', '9')).toEqual([
            { ...ID, value: '9' },
        ]);
        expect(withPathValue([ID], 'kind', 'dog')).toEqual([
            ID,
            { enabled: true, key: 'kind', value: 'dog' },
        ]);
    });
});
