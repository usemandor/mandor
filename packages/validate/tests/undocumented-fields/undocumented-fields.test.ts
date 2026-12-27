import { beforeAll, describe, expect, it } from 'vitest';

import { compileSchema, loadSchemaChecker, undocumentedFields } from '../../src/index.js';

beforeAll(async () => {
    await loadSchemaChecker();
});

const text = { type: 'string' };

function extras(schema: object, value: unknown): string[] {
    const compiled = compileSchema(JSON.stringify(schema));

    if (!compiled.ok) {
        throw new Error('the schema of the test does not compile');
    }

    return undocumentedFields(compiled.schema, value);
}

const ORDER = { type: 'object', properties: { id: text, 'a/b~c': text } };

describe('the fields of a value its schema does not name', () => {
    it('lists the pointer of each, escaped', () => {
        expect(extras(ORDER, { id: '1', cost: 2, 'd/e~f': 3 })).toEqual(['/cost', '/d~1e~0f']);
        expect(extras(ORDER, { id: '1', 'a/b~c': 'x' })).toEqual([]);
    });

    it('says one of each place however many items repeat it', () => {
        const list = { type: 'array', items: ORDER };

        expect(extras(list, [{ id: '1' }, { id: '2', cost: 1 }, { id: '3', cost: 2 }])).toEqual([
            '/1/cost',
        ]);
    });

    it('looks inside the properties the schema names, by position in a tuple too', () => {
        const schema = {
            type: 'object',
            properties: {
                order: ORDER,
                pair: { type: 'array', prefixItems: [ORDER, { type: 'string' }] },
            },
        };

        expect(extras(schema, { order: { cost: 1 }, pair: [{ cost: 1 }, 'x'] })).toEqual([
            '/order/cost',
            '/pair/0/cost',
        ]);
    });

    it.each([
        ['additionalProperties written true', { additionalProperties: true }],
        ['additionalProperties with a schema', { additionalProperties: { type: 'number' } }],
        ['unevaluatedProperties that admits them', { unevaluatedProperties: true }],
        ['a pattern that names them', { patternProperties: { '^x_': {} } }],
    ])('takes what the schema admits on purpose: %s', (_, admitting) => {
        expect(extras({ ...ORDER, ...admitting }, { id: '1', x_cost: 2 })).toEqual([]);
    });

    it('reports what a pattern does not name', () => {
        const schema = { ...ORDER, patternProperties: { '^x_': {} } };

        expect(extras(schema, { x_a: 1, cost: 2 })).toEqual(['/cost']);
    });

    it('reads the properties of every branch and reference as named', () => {
        const schema = {
            $defs: { Base: { type: 'object', properties: { id: text } } },
            allOf: [{ $ref: '#/$defs/Base' }],
            anyOf: [{ properties: { sku: text } }, { properties: { name: text } }],
        };

        expect(extras(schema, { id: '1', sku: 'a', name: 'b', cost: 1 })).toEqual(['/cost']);
    });

    it.each([
        ['an object that names no property', { type: 'object' }],
        ['an empty schema', {}],
        ['a reference that leaves the document', { $ref: 'https://example.com/a.json' }],
    ])('takes %s as a free map', (_, open) => {
        const schema = { type: 'object', properties: { metadata: open } };

        expect(extras(schema, { metadata: { any: 1 } })).toEqual([]);
    });

    it('says nothing of a schema that is no object, or of a value too deep to walk', () => {
        const deep = Array.from({ length: 2000 }).reduce<unknown>((held) => ({ held }), 1);

        expect(extras(ORDER, deep)).toEqual([]);

        const anything = compileSchema('true');

        expect(anything.ok && undocumentedFields(anything.schema, { a: 1 })).toEqual([]);
    });
});
