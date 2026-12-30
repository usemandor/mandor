import { describe, expect, it } from 'vitest';

import { saidMetaOf } from '../../src/workspace/said-meta.js';

function said(schema: Record<string, unknown>) {
    return saidMetaOf({ schema: JSON.stringify(schema) });
}

describe('what the contract of a row says', () => {
    it('reads the words of its schema and whether the row is required', () => {
        const schema = JSON.stringify({
            type: 'integer',
            minimum: 1,
            maximum: 50,
            default: 10,
            enum: [10, 20],
            deprecated: true,
        });

        expect(saidMetaOf({ required: true, schema })).toStrictEqual({
            default: '10',
            deprecated: true,
            enumValues: '10, 20',
            max: '50',
            min: '1',
            required: true,
            type: 'integer',
        });
    });

    it('marks a bound that leaves its number out, written either way', () => {
        expect(said({ type: 'number', exclusiveMinimum: 0, exclusiveMaximum: 9 })).toMatchObject({
            max: '<9',
            min: '>0',
        });
        expect(
            said({ type: 'integer', minimum: 1, exclusiveMinimum: true, exclusiveMaximum: false }),
        ).toStrictEqual({ min: '>1', type: 'integer' });
    });

    it('reads the row over what was typed beside it, and that over nothing', () => {
        expect(saidMetaOf({ meta: { required: true, type: 'string' } })).toStrictEqual({
            required: true,
            type: 'string',
        });
        expect(saidMetaOf({ required: false, meta: { required: true } })).toStrictEqual({
            required: false,
        });
        expect(
            saidMetaOf({ schema: '{"type":"string"}', meta: { type: 'integer' } }),
        ).toStrictEqual({ type: 'string' });
        expect(saidMetaOf({})).toBeUndefined();
        expect(said({})).toBeUndefined();
    });

    it('says no type of a shape it has no word for, and no list it cannot write back', () => {
        for (const schema of [
            { $ref: '#/components/schemas/Id' },
            { anyOf: [{ type: 'string' }, { type: 'integer' }] },
            { type: 'array', items: { type: 'string' } },
            { type: ['string', 'null'] },
        ]) {
            expect(said({ ...schema, default: 'a' })).toBeUndefined();
        }

        expect(said({ type: 'string', enum: ['a,b'], default: null })).toStrictEqual({
            type: 'string',
        });
        expect(said({ type: 'string', enum: [], minLength: 2 })).toStrictEqual({ type: 'string' });
    });

    it('keeps the digits of a long number', () => {
        expect(saidMetaOf({ schema: '{"default":9223372036854775807}' })).toStrictEqual({
            default: '9223372036854775807',
        });
    });
});
