import { describe, expect, it } from 'vitest';

import { standardExtras } from '../../src/export/standard-extras.js';

describe('what an item held beside its fields, in a standard', () => {
    it('keeps the keys the standard lists and the ones anyone may add, and no other', () => {
        const extras = { deprecated: true, 'x-own': 1, laterField: ['a'] };

        expect(standardExtras(extras, new Set(['deprecated']))).toEqual({
            deprecated: true,
            'x-own': 1,
        });
    });
});
