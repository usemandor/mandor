import { shortSchema } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { sampleOf, SENT } from '../../../src/openapi/import/sample-of.js';

const TEXT = { type: 'string' };

function at(name: string): { $ref: string } {
    return { $ref: `#/components/schemas/${name}` };
}

function rootOf(schemas: Record<string, unknown>): Record<string, unknown> {
    return { openapi: '3.0.3', components: { schemas } };
}

function madeFrom(name: string, schemas: Record<string, unknown>): unknown {
    const written = { schema: at(name), root: rootOf(schemas) };

    return sampleOf(written, written, SENT);
}

describe('a sample of models that cite one another', () => {
    it('leaves alone a schema that cites no such model', () => {
        const root = rootOf({ Line: { type: 'object', properties: { a: TEXT } } });

        expect(shortSchema(at('Line'), root)).toBeUndefined();
    });

    it('cuts a model that is being painted, leaving out what is not required', () => {
        const Node = {
            type: 'object',
            properties: {
                name: TEXT,
                parent: at('Node'),
                wrapped: { allOf: [at('Node')] },
                either: { anyOf: [at('Node'), { type: 'null' }] },
                children: { type: 'array', items: at('Node') },
                named: { type: 'object', additionalProperties: at('Node') },
            },
        };

        expect(madeFrom('Node', { Node })).toEqual({ name: 'string', children: [], named: {} });
    });

    it('paints a required one once more, with its own fields only', () => {
        const Node = {
            type: 'object',
            required: ['next'],
            properties: { name: TEXT, next: at('Node') },
        };

        expect(madeFrom('Node', { Node })).toEqual({
            name: 'string',
            next: { name: 'string', next: {} },
        });
    });

    it('asks for some of a list that asks for some', () => {
        const Node = {
            type: 'object',
            properties: {
                name: TEXT,
                children: { type: 'array', minItems: 1, items: at('Node') },
                named: { type: 'object', minProperties: 1, additionalProperties: at('Node') },
            },
        };

        expect(madeFrom('Node', { Node })).toMatchObject({
            children: [{ name: 'string' }],
            named: { property1: { name: 'string' } },
        });
    });

    it('paints a model that another loop or none asks for twice', () => {
        const schemas = {
            Order: { type: 'object', properties: { billing: at('Place'), home: at('Place') } },
            Place: { type: 'object', properties: { street: TEXT, inside: at('Place') } },
        };

        expect(madeFrom('Order', schemas)).toEqual({
            billing: { street: 'string' },
            home: { street: 'string' },
        });
    });

    it('names the kind of the alternative it takes, in the words of the discriminator', () => {
        const discriminator = { propertyName: 'kind', mapping: { a: at('Leaf').$ref } };
        const schemas = {
            Tree: {
                type: 'object',
                properties: {
                    root: { oneOf: [at('Leaf'), at('Tree')], discriminator },
                },
            },
            Leaf: { type: 'object', properties: { kind: TEXT, under: at('Tree') } },
        };

        expect(madeFrom('Tree', schemas)).toEqual({ root: { kind: 'a' } });
    });

    it('keeps what the schema says of itself beside a cycle', () => {
        const Node = {
            type: 'object',
            properties: {
                kept: { example: { any: 1 } },
                pair: { type: 'array', prefixItems: [TEXT], items: [TEXT] },
                when: { allOf: [TEXT], if: TEXT, then: TEXT, contains: TEXT },
                parent: at('Node'),
            },
        };

        expect(madeFrom('Node', { Node })).toMatchObject({ kept: { any: 1 } });
    });
});
