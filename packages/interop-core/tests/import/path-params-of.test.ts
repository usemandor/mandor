import { describe, expect, it } from 'vitest';

import { pathParamsOf } from '../../src/import/path-params-of.js';

describe('pathParamsOf', () => {
    it('keeps what a row says of itself: its note, and that it is switched off', () => {
        const lines = pathParamsOf([
            { name: 'id', value: '1', description: 'El pedido', disabled: true },
            { name: 'other', value: '2', description: '', disabled: false },
        ]);

        expect(lines).toEqual([
            { key: 'id', value: '1', enabled: false, description: 'El pedido' },
            { key: 'other', value: '2', enabled: true },
        ]);
    });

    it('ignores a row with no name', () => {
        expect(pathParamsOf([{ name: '', value: 'x' }])).toEqual([]);
    });
});
