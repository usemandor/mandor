import type { KeyValueMeta } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { contractEditOf } from '../../src/workspace/contract-edit.js';
import { type ContractRow, saidMetaOf } from '../../src/workspace/said-meta.js';

const SCHEMA = `{
  "type": "integer",
  "format": "int64",
  "description": "Cuántos caben",
  "minimum": 1,
  "maximum": 50
}`;

/** The row after its panel says what it said with `change` over it. */
function changed(row: ContractRow, change: KeyValueMeta): ContractRow {
    const before = saidMetaOf(row);

    return contractEditOf(row, before, { ...before, ...change });
}

describe('what a row keeps of a change in its type panel', () => {
    it('writes only the word that was touched inside the schema', () => {
        expect(changed({ required: true, schema: SCHEMA }, { max: '20' })).toStrictEqual({
            meta: undefined,
            schema: SCHEMA.replace('50', '20'),
        });
    });

    it('writes whether it is required where the row already says it', () => {
        expect(changed({ required: true, schema: SCHEMA }, { required: false })).toStrictEqual({
            meta: undefined,
            required: false,
            schema: SCHEMA,
        });
        expect(changed({ schema: SCHEMA }, { required: true })).toStrictEqual({
            meta: undefined,
            required: true,
            schema: SCHEMA,
        });
        expect(changed({ schema: SCHEMA, meta: { required: true } }, { max: '9' })).toStrictEqual({
            meta: { required: true },
            schema: SCHEMA.replace('50', '9'),
        });
        expect(changed({ required: false, meta: { type: 'string' } }, { required: true })).toEqual({
            meta: { type: 'string' },
            required: true,
        });
    });

    it('keeps the details beside a row that has no contract', () => {
        expect(changed({}, { type: 'string', required: true })).toStrictEqual({
            meta: { type: 'string', required: true },
        });
        expect(contractEditOf({ meta: { type: 'string' } }, { type: 'string' }, undefined)).toEqual(
            {
                meta: undefined,
            },
        );
    });

    it('changes nothing while what was said does not reach the contract', () => {
        const row = { schema: '{"type":"string","maxLength":5}' };

        expect(changed(row, { enumValues: '' })).toStrictEqual({});
        expect(changed(row, {})).toStrictEqual({});
        expect(changed({ schema: SCHEMA }, { required: false })).toStrictEqual({});
    });

    it('writes a bound over both of the keys that can say it', () => {
        const row = { required: true, schema: '{"type":"number","exclusiveMinimum":0}' };

        expect(changed(row, { min: '2' })).toMatchObject({
            schema: '{"type":"number","minimum":2}',
        });
        expect(changed(row, { min: undefined })).toMatchObject({ schema: '{"type":"number"}' });
    });

    it('takes out what clearing the type takes out, and no more of the schema', () => {
        const row = { required: true, schema: SCHEMA };

        expect(contractEditOf(row, saidMetaOf(row), undefined)).toStrictEqual({
            meta: undefined,
            required: false,
            schema: '{\n  "format": "int64",\n  "description": "Cuántos caben"\n}',
        });
    });

    it('writes the schema of a type picked over a shape it had no word for', () => {
        const row = {
            required: true,
            schema: '{"anyOf":[{"type":"string"}],"description":"x","default":"a"}',
        };

        expect(changed(row, { type: 'boolean' })).toMatchObject({
            schema: '{"description":"x","type":"boolean"}',
        });
        expect(changed(row, { deprecated: true })).toMatchObject({
            schema: '{"anyOf":[{"type":"string"}],"description":"x","default":"a","deprecated":true}',
        });
    });
});
