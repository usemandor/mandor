import { describe, expect, it } from 'vitest';

import { sharedModels } from '../../../src/openapi/export/shared-models.js';
import { errorsOf } from '../support/strictly-valid.js';
import { requestItem, workspaceOf, writtenDocument } from '../support/workspace-round-trip.js';

const TEXT = { type: 'string' };
const ORDER = { title: 'Order', type: 'object', properties: { id: TEXT } };
const REF = { $ref: '#/components/schemas/Order' };

/** A path per schema, each the answer of its own operation. */
function pathsOf(...schemas: unknown[]) {
    return Object.fromEntries(
        schemas.map((schema, at) => [
            `/p${String(at)}`,
            {
                get: {
                    responses: {
                        '200': {
                            description: 'OK',
                            content: { 'application/json': { schema } },
                        },
                    },
                },
            },
        ]),
    );
}

function shared(schemas: unknown[], components: Record<string, unknown> = {}) {
    return sharedModels(pathsOf(...schemas), components);
}

describe('a model written in several places', () => {
    it('keeps a component that is only true beside the models', () => {
        expect(shared([ORDER, ORDER], { Any: true }).schemas).toEqual({ Any: true, Order: ORDER });
    });

    it('passes over a schema that is only true or false', () => {
        expect(shared([true, ORDER, ORDER])).toEqual({
            paths: pathsOf(true, REF, REF),
            schemas: { Order: ORDER },
        });
    });

    it('goes once to the components, named by its title, whatever the order of its keys', () => {
        const same = { properties: { id: TEXT }, type: 'object', title: 'Order' };
        const inList = { type: 'array', items: ORDER };

        expect(shared([ORDER, same, inList])).toEqual({
            paths: pathsOf(REF, REF, { type: 'array', items: REF }),
            schemas: { Order: ORDER },
        });
    });

    it('takes a number after its name for each other model of that title', () => {
        const other = { title: 'Order', type: 'object', properties: { total: TEXT } };
        const second = { $ref: '#/components/schemas/Order2' };

        expect(shared([ORDER, other, ORDER, other])).toEqual({
            paths: pathsOf(REF, second, REF, second),
            schemas: { Order: ORDER, Order2: other },
        });
    });

    it('writes a title with spaces and signs as a name a component can hold', () => {
        const model = { title: ' Pedido único (v2) ', enum: ['a'] };

        expect(Object.keys(shared([model, model]).schemas)).toEqual(['Pedido_unico_v2']);
    });

    it('names a title of signs alone as a schema', () => {
        const model = { title: '¿?', enum: ['a'] };

        expect(Object.keys(shared([model, model]).schemas)).toEqual(['Schema']);
    });

    it('keeps inside a shared model what only that model holds', () => {
        const inner = { title: 'Line', type: 'object', properties: { sku: TEXT } };
        const outer = { title: 'Cart', type: 'object', properties: { line: inner } };

        expect(shared([outer, outer]).schemas).toEqual({ Cart: outer });
    });

    it('shares a model both inside another and on its own', () => {
        const list = { title: 'List', type: 'object', properties: { first: ORDER } };
        const { schemas } = shared([list, list, ORDER]);

        expect(schemas).toEqual({
            List: { ...list, properties: { first: REF } },
            Order: ORDER,
        });
    });

    it('stays where it is when it is written once, or has no title', () => {
        const plain = { type: 'object', properties: { id: TEXT } };

        expect(shared([ORDER, plain, plain])).toEqual({
            paths: pathsOf(ORDER, plain, plain),
            schemas: {},
        });
    });

    it('stays where its title only repeats the name it hangs from', () => {
        const label = { title: 'User Id', type: 'integer' };
        const holder = { type: 'object', properties: { user_id: label } };
        const list = { type: 'object', properties: { user_id: label, other: TEXT } };

        expect(shared([holder, list]).schemas).toEqual({});
    });

    it('is shared where its title repeats a name and it holds a model', () => {
        const order = { type: 'object', properties: { order: ORDER } };
        const other = { type: 'object', properties: { order: ORDER, id: TEXT } };

        expect(shared([order, other]).schemas).toEqual({ Order: ORDER });
    });

    it('stays where a schema has an address of its own', () => {
        const model = { ...ORDER, $id: 'https://a.test/order' };
        const inside = { type: 'object', properties: { a: { ...ORDER, $anchor: 'here' } } };

        expect(shared([model, model, inside, inside]).schemas).toEqual({});
    });

    it('takes the component that already says it, under the name of its title', () => {
        const list = { $ref: '#/components/schemas/Pedido' };
        const bare = { discriminator: { propertyName: 'k', mapping: { a: 'Pedido' } } };
        const field = { $ref: '#/components/schemas/Pedido/properties/id' };
        const inside = { allOf: [list, bare, field] };

        expect(shared([inside, ORDER], { Pedido: ORDER })).toEqual({
            paths: pathsOf(
                {
                    allOf: [
                        REF,
                        {
                            discriminator: {
                                propertyName: 'k',
                                mapping: { a: '#/components/schemas/Order' },
                            },
                        },
                        { $ref: '#/components/schemas/Order/properties/id' },
                    ],
                },
                REF,
            ),
            schemas: { Order: ORDER },
        });
    });

    it('leaves a component its own name while nothing else says it', () => {
        const uses = { $ref: '#/components/schemas/Pedido' };

        expect(shared([uses, uses], { Pedido: ORDER })).toEqual({
            paths: pathsOf(uses, uses),
            schemas: { Pedido: ORDER },
        });
    });

    it('takes a component of its own name when that one says it', () => {
        const { schemas } = shared([ORDER], { Pedido: ORDER, Order: ORDER });

        expect(schemas).toEqual({ Pedido: ORDER, Order: ORDER });
    });

    it('tells models that point at components by what those say, loops included', () => {
        const node = { type: 'object', properties: { next: { $ref: '#/components/schemas/A' } } };
        const holds = (name: string) => ({
            title: 'Holder',
            type: 'object',
            properties: { it: { $ref: `#/components/schemas/${name}`, description: 'x' } },
        });
        const other = { type: 'object', properties: { next: { $ref: '#/components/schemas/B' } } };
        const { schemas } = shared([holds('A'), holds('A'), holds('B')], { A: node, B: other });

        expect(Object.keys(schemas)).toEqual(['A', 'B', 'Holder']);
    });

    it('leaves alone the inside of a component something points into', () => {
        const list = { type: 'object', properties: { first: ORDER } };
        const into = { $ref: '#/components/schemas/List/properties/first/properties/id' };
        const { schemas } = shared([ORDER, ORDER, into], { List: list });

        expect(schemas).toEqual({ List: list, Order: ORDER });
    });

    it('is shared by every body, answer and parameter of a document that stays valid', async () => {
        const schema = JSON.stringify(ORDER);
        const json = { contentType: 'application/json', body: '{"id":"1"}', schema };
        const answer = { name: 'Ok', status: '200', ...json };
        const body = { type: 'json', content: '{"id":"1"}' };
        const document = writtenDocument(
            workspaceOf([
                requestItem('One', { body, bodySchema: schema, examples: [answer] }),
                requestItem('Two', { method: 'PUT', body, bodySchema: schema }),
            ]),
        );

        expect(document['components']).toEqual({ schemas: { Order: ORDER } });
        expect(JSON.stringify(document['paths']).split(JSON.stringify(REF))).toHaveLength(4);
        expect(await errorsOf(document)).toEqual([]);
    });
});
