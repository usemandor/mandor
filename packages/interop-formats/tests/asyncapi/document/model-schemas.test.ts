import { describe, expect, it } from 'vitest';

import { isModelSchema, withPlainSchemas } from '../../../src/asyncapi/document/model-schemas.js';

const WRAPPED = {
    schemaFormat: 'application/schema+json;version=draft-07',
    schema: { type: 'string' },
};
const AVRO = { schemaFormat: 'application/vnd.apache.avro', schema: { type: 'record' } };

describe('the schemas of components that are models', () => {
    it.each([true, false, {}, { type: 'object' }])('takes %o', (schema) => {
        expect(isModelSchema(schema)).toBe(true);
    });

    it.each(['syntax = "proto3";', undefined, AVRO, { type: 'record', fields: [] }])(
        'leaves %o where it was',
        (schema) => {
            expect(isModelSchema(schema)).toBe(false);
        },
    );

    it('reads one said in JSON Schema out of what says so', () => {
        const declared = { components: { schemas: { A: WRAPPED, B: AVRO } } };

        expect(withPlainSchemas(declared)).toEqual({
            components: { schemas: { A: { type: 'string' }, B: AVRO } },
        });
    });

    it('leaves a document with no schema as it was', () => {
        const declared = { asyncapi: '3.0.0' };

        expect(withPlainSchemas(declared)).toBe(declared);
    });
});
