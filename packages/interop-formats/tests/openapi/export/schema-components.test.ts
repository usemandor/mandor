import {
    documentYamlOf,
    type InteropResponseExample,
    schemaComponents,
} from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { irToDocument } from '../../../src/openapi/export/interop-to-document.js';
import { documentToInterop } from '../../../src/openapi/import/document-to-interop.js';
import { documentOf, httpOf, operationOf } from '../support/paths-document.js';
import { errorsOf } from '../support/strictly-valid.js';

const ROLE = { type: 'object', properties: { name: { type: 'string' } } };

/** A schema whose one property is the definition `Role` it carries. */
function withRole(role: unknown = ROLE) {
    return {
        type: 'object',
        properties: { role: { $ref: '#/$defs/Role' } },
        $defs: { Role: role },
    };
}

function answer(schema: unknown): InteropResponseExample {
    return {
        name: '200',
        status: '200',
        contentType: 'application/json',
        body: '{}',
        schema: JSON.stringify(schema),
    };
}

function operation(path: string, responses: InteropResponseExample[]) {
    return operationOf({ name: path, channel: path, http: httpOf({ path, responses }) });
}

function written(...schemas: unknown[]) {
    return irToDocument(
        documentOf({
            operations: schemas.map((schema, at) =>
                operation(`/op${String(at)}`, [answer(schema)]),
            ),
        }),
    );
}

describe('the definitions of a schema in an OpenAPI document', () => {
    it('move to components, and every reference follows them', async () => {
        const document = written(withRole());

        expect(document['components']).toEqual({ schemas: { Role: ROLE } });
        expect(JSON.stringify(document['paths'])).toContain('"#/components/schemas/Role"');
        expect(JSON.stringify(document)).not.toContain('$defs');
        await expect(errorsOf(document)).resolves.toEqual([]);
    });

    it('are one component when two operations share a name and a content', () => {
        const document = written(withRole(), withRole());

        expect(document['components']).toEqual({ schemas: { Role: ROLE } });
    });

    it('take a free name when the same name says something else', async () => {
        const other = { type: 'string' };
        const document = written(withRole(), withRole(other), withRole(other));

        expect(document['components']).toEqual({ schemas: { Role: ROLE, Role2: other } });
        expect(JSON.stringify(document['paths'])).toContain('#/components/schemas/Role2');
        await expect(errorsOf(document)).resolves.toEqual([]);
    });

    it('keep the nested ones and the ones that name each other', async () => {
        const schema = {
            $ref: '#/$defs/Node',
            $defs: {
                Node: {
                    type: 'object',
                    properties: {
                        leaf: { $ref: '#/$defs/Node/$defs/Leaf' },
                        next: { $ref: '#/$defs/Other' },
                    },
                    $defs: { Leaf: { type: 'integer' } },
                },
                Other: { type: 'array', items: { $ref: '#/$defs/Node' } },
            },
        };
        const document = written(schema, schema);

        expect(document['components']).toEqual({
            schemas: {
                Node: {
                    type: 'object',
                    properties: {
                        leaf: { $ref: '#/components/schemas/Leaf' },
                        next: { $ref: '#/components/schemas/Other' },
                    },
                },
                Leaf: { type: 'integer' },
                Other: { type: 'array', items: { $ref: '#/components/schemas/Node' } },
            },
        });
        await expect(errorsOf(document)).resolves.toEqual([]);
    });

    it('move from a parameter and from a body as well', async () => {
        const schema = JSON.stringify(withRole());
        const document = irToDocument(
            documentOf({
                operations: [
                    operationOf({
                        http: httpOf({
                            method: 'POST',
                            parameters: [
                                { name: 'f', in: 'query', required: false, value: '', schema },
                            ],
                            requestBody: {
                                contentType: 'application/json',
                                value: '{}',
                                schema,
                                required: true,
                            },
                        }),
                    }),
                ],
            }),
        );

        expect(document['components']).toEqual({ schemas: { Role: ROLE } });
        expect(JSON.stringify(document)).not.toContain('$defs');
        await expect(errorsOf(document)).resolves.toEqual([]);
    });

    it('come back as a model the schema of the example calls, and out again as the same', async () => {
        const first = written(withRole());
        const ir = await documentToInterop(documentYamlOf(first));
        const second = irToDocument(ir);

        expect(ir.models?.map(({ name }) => name)).toEqual(['Role']);
        expect(JSON.parse(ir.operations[0]?.http?.responses[0]?.schema ?? '')).toEqual({
            type: 'object',
            properties: { role: { $ref: 'Role' } },
        });
        expect(second['components']).toEqual(first['components']);
        expect(second['paths']).toEqual(first['paths']);
    });
});

describe('the references a schema cannot take to components as they are', () => {
    it('hoists the schema itself when it points at itself', async () => {
        const tree = {
            title: 'Tree',
            type: 'object',
            properties: { children: { type: 'array', items: { $ref: '#' } } },
        };
        const document = written(tree);

        expect(document['components']).toEqual({
            schemas: {
                Tree: {
                    ...tree,
                    properties: {
                        children: { type: 'array', items: { $ref: '#/components/schemas/Tree' } },
                    },
                },
            },
        });
        await expect(errorsOf(document)).resolves.toEqual([]);
    });

    it('leaves a reference that is none of its definitions as it was written', () => {
        const hoist = schemaComponents();
        const away = { $ref: 'other.json#/Role' };

        expect(hoist.hoisted({ items: away, $defs: { Role: ROLE } })).toEqual({ items: away });
    });

    it('moves a definition that is only true, and one that names what is elsewhere', () => {
        const hoist = schemaComponents();
        const schema = hoist.hoisted({
            properties: {
                open: { $ref: '#/$defs/Any', tags: true },
                away: { $ref: '#/$defs/Away' },
            },
            $defs: { Any: true, Away: { $ref: 'other.json#/Role' } },
        });

        expect(schema).toMatchObject({
            properties: {
                open: { $ref: '#/components/schemas/Any' },
                away: { $ref: '#/components/schemas/Away' },
            },
        });
        expect(hoist.components()).toEqual({ Any: true, Away: { $ref: 'other.json#/Role' } });
    });

    it('names Schema the definition a reference asks for without saying its name', () => {
        const hoist = schemaComponents();
        const schema = hoist.hoisted({ items: { $ref: '#/$defs' }, $defs: { Role: ROLE } });

        expect(schema).toEqual({ items: { $ref: '#/components/schemas/Schema' } });
        expect(hoist.components()).toEqual({ Role: ROLE, Schema: {} });
    });

    it('keeps a pointer into a definition, and one into the schema beside them', () => {
        const hoist = schemaComponents();
        const schema = hoist.hoisted({
            properties: {
                id: { type: 'integer' },
                same: { $ref: '#/properties/id' },
                name: { $ref: '#/$defs/Role/properties/name' },
            },
            $defs: { Role: ROLE },
        });

        expect(schema).toEqual({ $ref: '#/components/schemas/Schema' });
        expect(hoist.components()).toMatchObject({
            Schema: {
                properties: {
                    same: { $ref: '#/components/schemas/Schema/properties/id' },
                    name: { $ref: '#/components/schemas/Role/properties/name' },
                },
            },
        });
    });

    it('writes an empty component for a definition nobody wrote, so no reference dangles', () => {
        const hoist = schemaComponents();

        hoist.hoisted({ items: { $ref: '#/$defs/Gone' }, $defs: { Other: {} } });

        expect(hoist.components()).toEqual({ Other: {}, Gone: {} });
    });

    it('names a component with the letters a component can take', () => {
        const hoist = schemaComponents();

        hoist.hoisted({ $ref: '#/$defs/Rol~1Año', $defs: { 'Rol/Año': ROLE } });

        expect(Object.keys(hoist.components())).toEqual(['Rol_Ano']);
    });

    it('reads definitions under the older key, and leaves data that looks like a reference', () => {
        const hoist = schemaComponents();
        const schema = hoist.hoisted({
            type: 'object',
            default: { $ref: '#/definitions/Role' },
            properties: { $defs: { type: 'string' }, role: { $ref: '#/definitions/Role' } },
            discriminator: { propertyName: 'k', mapping: { r: '#/definitions/Role' } },
            definitions: { Role: ROLE },
        });

        expect(schema).toEqual({
            type: 'object',
            default: { $ref: '#/definitions/Role' },
            properties: {
                $defs: { type: 'string' },
                role: { $ref: '#/components/schemas/Role' },
            },
            discriminator: { propertyName: 'k', mapping: { r: '#/components/schemas/Role' } },
        });
    });

    it('leaves a schema with an address of its own as it is', () => {
        const own = { $id: 'https://a.test/s', items: { $ref: '#/$defs/A' }, $defs: { A: {} } };
        const hoist = schemaComponents();

        expect(hoist.hoisted(own)).toBe(own);
        expect(hoist.components()).toEqual({});
    });
});
