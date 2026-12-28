import { describe, expect, it } from 'vitest';

import { batchName } from '../../src/import/batch-name.js';

describe('what names the workspace a document makes', () => {
    it('is the folder of the first file picked, when it sits in one', () => {
        expect(batchName([{ path: 'shop/openapi.yaml' }], 'Shop API')).toBe('shop');
    });

    it('is what the document calls itself otherwise', () => {
        expect(batchName([{ path: 'openapi.yaml' }], 'Shop API')).toBe('Shop API');
        expect(batchName([], 'Shop API')).toBe('Shop API');
    });
});
