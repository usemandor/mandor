import { describe, expect, it } from 'vitest';

import { writtenItemFields } from '@mandor/schema';

describe('the fields of an item as an import writes them', () => {
    it('names each example apart, leaves a shared response as its name and tells its files', () => {
        const written = writtenItemFields({
            method: 'POST',
            body: { type: 'form', fields: [{ key: 'file', kind: 'file', value: '' }] },
            examples: [
                { name: '200', contentType: 'application/json' },
                { name: '200', contentType: 'application/xml' },
                { $ref: 'NotFound', status: '404' },
                { status: '500' },
            ],
        });

        expect(written).toEqual({
            method: 'POST',
            body: {
                type: 'form',
                fields: [{ key: 'file', kind: 'file', value: '', local: { id: 'file#0' } }],
            },
            examples: [
                { name: '200', contentType: 'application/json' },
                { name: '200 (2)', contentType: 'application/xml' },
                { $ref: 'NotFound' },
            ],
        });
    });

    it('leaves an item with nothing to change as it came', () => {
        const fields = { method: 'GET', url: '/pets' };

        expect(writtenItemFields(fields)).toEqual(fields);
    });
});
