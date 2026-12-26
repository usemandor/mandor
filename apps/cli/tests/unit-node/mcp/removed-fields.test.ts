import { describe, expect, it } from 'vitest';

import { withoutRemoved } from '../../../src/mcp/removed-fields.js';

describe('the fields an edit takes away', () => {
    it('drops what is null and keeps every other value, false and empty included', () => {
        expect(withoutRemoved({ a: null, b: false, c: '', d: 0, e: [] })).toEqual({
            b: false,
            c: '',
            d: 0,
            e: [],
        });
    });
});
