import { describe, expect, it } from 'vitest';

import { holdsMeta, holdsRequired, holdsUnsaidMeta } from '../../src/workspace/unkept-row-meta.js';
import { NO_PARTS, partsSchema } from '../../src/workspace/unkept-rows.js';

const ROW = { key: 'a', value: '1' };

/** A request of one row in one of its tables. */
function partsOf(row: Record<string, unknown>, table = 'query') {
    return partsSchema.parse({ [table]: [{ ...ROW, ...row }] });
}

function unsaid(row: Record<string, unknown>, table = 'query', bodySchema = '') {
    return holdsUnsaidMeta({ ...partsOf(row, table), bodySchema });
}

describe('the details of a row a format has no place for', () => {
    it.each([
        ['a type', { meta: { type: 'string' } }],
        ['a default', { meta: { default: '2' } }],
        ['its values', { meta: { enumValues: 'a, b' } }],
        ['a bound', { meta: { max: '3' } }],
        ['that it is deprecated', { meta: { deprecated: true } }],
        ['that it is required', { meta: { required: true } }],
    ])('are lost when they say %s', (_name, row) => {
        expect(holdsMeta(partsOf(row))).toBe(true);
    });

    it.each([
        ['nothing', {}],
        ['nothing, left empty', { meta: { default: '', enumValues: '', min: '', max: '' } }],
        ['that it is optional', { meta: { required: false, deprecated: false } }],
        ['something that does not read', { meta: 3 }],
    ])('are not when they say %s', (_name, row) => {
        expect(holdsMeta(partsOf(row))).toBe(false);
    });

    it('asks nothing of a path row for being required, which it is by nature', () => {
        expect(holdsMeta(partsOf({ meta: { required: true } }, 'pathParams'))).toBe(false);
        expect(holdsMeta(partsOf({ meta: { type: 'string' } }, 'pathParams'))).toBe(true);
        expect(holdsRequired(partsOf({ required: true }, 'pathParams'))).toBe(false);
    });

    it('loses that the document asks for a row, not that it does not', () => {
        expect(holdsRequired(partsOf({ required: true }))).toBe(true);
        expect(holdsRequired(partsOf({ required: true }, 'headers'))).toBe(true);
        expect(holdsRequired(partsOf({ required: false }))).toBe(false);
        expect(holdsRequired(NO_PARTS)).toBe(false);
    });
});

describe('the details of a row an OpenAPI document writes', () => {
    const ALL = {
        type: 'integer',
        default: '2',
        enumValues: '1, 2',
        min: '>0',
        max: '5',
        deprecated: true,
        required: true,
    };

    it.each(['query', 'headers', 'pathParams'])('are all kept in %s', (table) => {
        expect(unsaid({ meta: ALL }, table)).toBe(false);
    });

    it.each([
        ['a bound of a row with no type', { meta: { min: '1' } }],
        ['a bound of a type without them', { meta: { type: 'boolean', max: '1' } }],
        ['a bound that is no number', { meta: { type: 'integer', max: 'many' } }],
        ['what the schema written beside it does not say', { schema: '{}', meta: ALL }],
        ['that it is required, against the document', { required: false, meta: ALL }],
    ])('lose %s', (_name, row) => {
        expect(unsaid(row)).toBe(true);
    });

    it('keep what the schema written beside the row says too', () => {
        const schema = '{"type":"array","items":{"type":"string"}}';

        expect(unsaid({ schema, meta: { type: 'string' } })).toBe(false);
    });

    it('lose the details of a header that is no parameter, or of the cookie', () => {
        const meta = { type: 'string' };

        expect(unsaid({ key: 'Authorization', meta }, 'headers')).toBe(true);
        expect(unsaid({ key: 'Cookie', meta: { required: true } }, 'headers')).toBe(true);
        expect(unsaid({ key: 'Cookie', meta: { required: false } }, 'headers')).toBe(false);
    });

    it('lose what a second row of one name says apart from the first that is on', () => {
        const rows = [
            { ...ROW, meta: { type: 'string' }, enabled: false },
            { ...ROW, meta: { type: 'integer' } },
            { ...ROW, meta: { type: 'integer' } },
        ];
        const held = { ...partsSchema.parse({ query: rows.slice(1) }), bodySchema: '' };
        const apart = { ...partsSchema.parse({ query: rows }), bodySchema: '' };

        expect(holdsUnsaidMeta(held)).toBe(false);
        expect(holdsUnsaidMeta(apart)).toBe(true);
    });

    it('judge the fields of a body only when it writes no schema of its own', () => {
        const fields = [{ ...ROW, meta: { min: '1' } }];
        const body = { type: 'urlencoded', content: '', fields };
        const held = partsSchema.parse({ body });

        expect(holdsUnsaidMeta({ ...held, bodySchema: '' })).toBe(true);
        expect(holdsUnsaidMeta({ ...held, bodySchema: '{}' })).toBe(false);
    });
});
