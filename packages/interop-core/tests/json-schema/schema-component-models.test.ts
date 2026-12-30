// `schema-components.ts` with the models of a workspace: each one is a component under its name,
// and what calls one points at it. `model-nodes.ts` and `opened-schema.ts` say how.
import { describe, expect, it } from 'vitest';

import { modelNodes } from '../../src/json-schema/model-nodes.js';
import { openedBy } from '../../src/json-schema/opened-schema.js';
import { asWritten, schemaComponents } from '../../src/json-schema/schema-components.js';

const COMPONENT = '#/components/schemas/';

const MODELS = [
    {
        name: 'Order',
        schema: '{"type":"object","properties":{"lines":{"type":"array","items":{"$ref":"Line"}}}}',
        description: 'What a buyer asks for',
    },
    {
        name: 'Line',
        schema: `{
    // a line of an order
    "properties": {"order": {"$ref": "Order"}, "sku": {"$ref": "#/properties/code"}, "code": {}},
}`,
    },
    { name: 'Anything', schema: 'true' },
    { name: 'Half', schema: '' },
];

describe('the components of a workspace with models', () => {
    it('are its models, in order, calling each other and themselves by components', () => {
        const components = schemaComponents(MODELS).components();

        expect(Object.keys(components)).toEqual(['Order', 'Line', 'Anything', 'Half']);
        expect(components['Order']).toEqual({
            description: 'What a buyer asks for',
            type: 'object',
            properties: { lines: { type: 'array', items: { $ref: `${COMPONENT}Line` } } },
        });
        expect(components['Line']).toEqual({
            properties: {
                order: { $ref: `${COMPONENT}Order` },
                sku: { $ref: `${COMPONENT}Line/properties/code` },
                code: {},
            },
        });
        expect(components['Anything']).toBe(true);
    });

    it('take what a schema calls by name, and leave a name no model has as written', () => {
        const hoist = schemaComponents(MODELS);
        const written = hoist.hoisted({ anyOf: [{ $ref: 'Order' }, { $ref: 'Gone' }] });

        expect(written).toEqual({ anyOf: [{ $ref: `${COMPONENT}Order` }, { $ref: 'Gone' }] });
    });

    it('give a definition that asks for the name of a model another one', () => {
        const hoist = schemaComponents(MODELS);
        const written = hoist.hoisted({
            properties: { own: { $ref: '#/$defs/Line' }, named: { $ref: 'Line' } },
            $defs: { Line: { type: 'string' } },
        });

        expect(written['properties']).toEqual({
            own: { $ref: `${COMPONENT}Line2` },
            named: { $ref: `${COMPONENT}Line` },
        });
        expect(hoist.components()['Line2']).toEqual({ type: 'string' });
    });

    it('keep the definitions a model carries inside it, pointed at by the component', () => {
        const hoist = schemaComponents([
            { name: 'Pet', schema: '{"items":{"$ref":"#/$defs/Tag"},"$defs":{"Tag":{}}}' },
            { name: 'Own', schema: '{"$id":"urn:own","items":{"$ref":"#/$defs/x"}}' },
        ]);

        expect(hoist.components()).toEqual({
            Pet: { items: { $ref: `${COMPONENT}Pet/$defs/Tag` }, $defs: { Tag: {} } },
            Own: { $id: 'urn:own', items: { $ref: '#/$defs/x' } },
        });
    });
});

describe('a schema as a reader of types sees it', () => {
    const opened = openedBy(modelNodes(MODELS));

    it('is what it calls when all it says is a call, its models among its definitions', () => {
        const read = opened({ $ref: 'Order' });

        expect(read['type']).toBe('object');
        expect(read['properties']).toEqual({
            lines: { type: 'array', items: { $ref: '#/$defs/model:Line' } },
        });
        expect(Object.keys(read['$defs'] as object)).toEqual(['model:Order', 'model:Line']);
    });

    it('walks each model once however many schemas reach it', () => {
        let reads = 0;
        const chain = Array.from({ length: 20 }, (_, index) => {
            const items = index === 0 ? {} : { $ref: `M${String(index - 1)}` };
            const node = Object.defineProperty({}, 'items', {
                enumerable: true,
                get: () => {
                    reads += 1;

                    return items;
                },
            });

            return [`M${String(index)}`, node] as const;
        });
        const read = openedBy(new Map(chain));

        read({ $ref: 'M19' });

        const first = reads;

        for (const [name] of chain) {
            read({ $ref: name });
        }

        expect(first).toBeGreaterThan(0);
        expect(reads).toBe(first);
    });

    it('is the very same schema when it calls no model', () => {
        const schema = { type: 'string' };

        expect(opened(schema)).toBe(schema);
        expect(asWritten.opened(schema)).toBe(schema);
        expect(asWritten(schema)).toBe(schema);
    });
});
