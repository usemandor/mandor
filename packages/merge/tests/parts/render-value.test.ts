import { describe, expect, it } from 'vitest';

import { isEntries, renderValue } from '../../src/parts/render-value.js';

describe('a value of a file as lines', () => {
    it('joins the halves of a row by the list that holds it', () => {
        const rows = [{ key: 'a', value: 1 }];

        expect(renderValue(rows, 'headers')).toEqual([{ text: 'a: 1' }]);
        expect(renderValue(rows, 'query')).toEqual([{ text: 'a=1' }]);
        expect(renderValue([{ name: 'n', secret: false }], 'variables')).toEqual([{ text: 'n: ' }]);
    });

    it('takes a map apart from a list and from nothing', () => {
        expect([isEntries({}), isEntries([]), isEntries(null)]).toEqual([true, false, false]);
        expect(renderValue(true, 'retry')).toEqual([{ text: 'true' }]);
        expect(renderValue(undefined, 'retry')).toEqual([]);
    });
});
