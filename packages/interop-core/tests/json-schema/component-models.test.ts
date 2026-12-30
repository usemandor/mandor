import { describe, expect, it } from 'vitest';

import { componentModels } from '../../src/json-schema/component-models.js';

function ref(name: string): Record<string, unknown> {
    return { $ref: `#/components/schemas/${name}` };
}

function declaring(schemas: Record<string, unknown>): Record<string, unknown> {
    return { components: { schemas } };
}

function parsed(text: string | undefined): unknown {
    return JSON.parse(text ?? 'null');
}

describe('the schemas of components as models', () => {
    it('takes each one once, in the order written, calling the others by name', () => {
        const { models: read } = componentModels(
            declaring({
                Order: { type: 'object', properties: { line: ref('Line') } },
                Line: { type: 'object', properties: { order: ref('Order') } },
                Any: true,
                None: false,
            }),
        );
        const models = read();

        expect(models.map(({ name }) => name)).toEqual(['Order', 'Line', 'Any', 'None']);
        expect(models.map(({ schema }) => parsed(schema))).toEqual([
            { type: 'object', properties: { line: { $ref: 'Line' } } },
            { type: 'object', properties: { order: { $ref: 'Order' } } },
            {},
            false,
        ]);
    });

    it('follows a name no model can take to the nearest one, never taking one that is there', () => {
        const long = 'x'.repeat(300);
        const { models, calling } = componentModels(
            declaring({
                'Pet Store': {},
                Pet_Store: {},
                pet_store: {},
                '.hidden': {},
                CON: {},
                [long]: {},
            }),
        );
        const names = models().map(({ name }) => name);

        expect(names.slice(0, 5)).toEqual([
            'Pet_Store-3',
            'Pet_Store',
            'pet_store-2',
            '_hidden',
            'CON_',
        ]);
        expect(names[5]).toMatch(/^x+$/);
        expect(names[5]).not.toBe(long);
        // The one whose name had to change keeps what the document files it under.
        expect(models().map(({ key }) => key)).toEqual([
            'Pet Store',
            undefined,
            'pet_store',
            '.hidden',
            'CON',
            long,
        ]);
        expect(parsed(calling(ref('Pet Store')))).toEqual({ $ref: 'Pet_Store-3' });
    });

    it('calls by name what a discriminator maps, by pointer or by itself', () => {
        const { calling } = componentModels(declaring({ Dog: {}, 'a cat': {} }));
        const schema = {
            oneOf: [ref('Dog')],
            discriminator: { propertyName: 'kind', mapping: { d: 'Dog', c: 'a cat', o: 'Other' } },
        };

        expect(parsed(calling(schema))).toEqual({
            oneOf: [{ $ref: 'Dog' }],
            discriminator: { propertyName: 'kind', mapping: { d: 'Dog', c: 'a_cat', o: 'Other' } },
        });
    });

    it('takes along what a reference reaches inside a schema, its models still by name', () => {
        const { calling } = componentModels(
            declaring({ A: { properties: { b: { items: ref('B') } } }, B: {} }),
        );

        expect(parsed(calling(ref('A/properties/b')))).toEqual({
            $ref: '#/$defs/b',
            $defs: { b: { items: { $ref: 'B' } } },
        });
    });

    it('keeps the pointers of a schema into itself inside its model', () => {
        const { models } = componentModels(
            declaring({ A: { items: ref('A/$defs/b'), $defs: { b: ref('A') } } }),
        );

        expect(models().map(({ schema }) => parsed(schema))).toEqual([
            { items: { $ref: '#/$defs/b' }, $defs: { b: { $ref: 'A' } } },
        ]);
    });

    it.each([{ type: 'string' }, { $ref: '#/components/schemas/Gone' }, 'no schema'])(
        'has nothing to call in %j',
        (schema) => {
            expect(componentModels(declaring({ A: {} })).calling(schema)).toBeUndefined();
        },
    );
});
