import { describe, expect, it } from 'vitest';

import { NO_PARTS, partsSchema } from '../../src/workspace/unkept-rows.js';

describe('the parts of a request a format may lose', () => {
    it('reads what holds nothing, or does not read, as no parts', () => {
        expect(partsSchema.parse({})).toEqual(NO_PARTS);
        expect(partsSchema.parse({ query: 1, body: 'x', auth: null })).toEqual(NO_PARTS);
    });

    it('reads a row that says nothing as one that is on', () => {
        expect(partsSchema.parse({ query: [{}, 'x'] }).query).toEqual([
            { key: '', value: '', enabled: true, description: '', schema: '', contentType: '' },
            { key: '', value: '', enabled: true, description: '', schema: '', contentType: '' },
        ]);
    });
});
