import { describe, expect, it } from 'vitest';

import { painted } from '../../src/json-schema/painted-schema.js';

const NODE = { $ref: '#/$defs/Node' };

describe('models painted apart for a sample', () => {
    it('keep a schema that says yes or no, and an alternative with no discriminator', () => {
        const Node = { properties: { any: true, never: false, next: NODE } };
        const written = painted({ oneOf: [NODE, true] }, { $defs: { Node } }, false);

        expect(written.schema).toEqual({ oneOf: [{ $ref: '#/$defs/x-mandor-painted/0/Node' }] });
        expect(written.root).toMatchObject({
            $defs: {
                'x-mandor-painted': {
                    '0': { Node: { properties: { any: true, never: false } } },
                },
            },
        });
    });

    it('keep the kind of an untyped model cut where it cites itself', () => {
        const list = { items: { $ref: '#/$defs/List' } };
        const keyed = { additionalProperties: { $ref: '#/$defs/Map' } };
        const bare = { properties: { next: { $ref: '#/$defs/Bare' } } };
        const written = painted(
            {
                allOf: [
                    { $ref: '#/$defs/List' },
                    { $ref: '#/$defs/Map' },
                    { $ref: '#/$defs/Bare' },
                ],
            },
            { $defs: { List: list, Map: keyed, Bare: bare } },
            false,
        );

        expect(written.root).toMatchObject({
            $defs: {
                'x-mandor-painted': {
                    '0': { List: { type: 'array' } },
                    '1': { Map: { type: 'object' } },
                    '2': { Bare: {} },
                },
            },
        });
    });

    it('keep a list of itself a list where it is left empty', () => {
        const Tree = { minItems: 1, items: { $ref: '#/$defs/Tree' } };
        const written = painted({ $ref: '#/$defs/Tree' }, { $defs: { Tree } }, false);

        expect(written.root).toMatchObject({
            $defs: { 'x-mandor-painted': { '1': { Tree: { items: { type: 'array' } } } } },
        });
    });

    it('point a discriminator at the model painted, however it named it', () => {
        const Cat = { type: 'object', properties: { kind: { type: 'string' } } };
        const mapping = {
            cat: '#/components/schemas/Cat',
            short: 'Cat',
            dog: '#/components/schemas/Dog',
        };
        const schema = {
            oneOf: [{ $ref: '#/components/schemas/Cat' }],
            discriminator: { propertyName: 'kind', mapping },
        };
        const written = painted(schema, { components: { schemas: { Cat } } }, false);
        const place = '#/$defs/x-mandor-painted/0/Cat';

        expect(written.schema).toMatchObject({
            discriminator: {
                mapping: { cat: place, short: place, dog: '#/components/schemas/Dog' },
            },
        });
    });
});
