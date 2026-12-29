import { describe, expect, it } from 'vitest';

import { pathsOfDocument } from '../../../src/openapi/export/document-paths.js';
import { documentOf, httpOf, operationOf } from '../support/paths-document.js';

describe('the paths of the document', () => {
    it('leaves out a key of the file that OpenAPI has no place for', () => {
        const extras = { deprecated: true, laterField: ['a'] };
        const ir = documentOf({
            channels: [{ name: '/pets', address: '/pets', extras: {} }],
            operations: [operationOf({ name: 'Pets', extras, http: httpOf({ method: 'GET' }) })],
        });

        const written = pathsOfDocument(ir)['/pets']?.['get'];

        expect(written).toHaveProperty('deprecated', true);
        expect(written).not.toHaveProperty('laterField');
    });

    it('groups the operations under their path, the known keys over the loose ones', () => {
        const ir = documentOf({
            channels: [{ name: '/pets', address: '/pets', extras: {} }],
            operations: [
                operationOf({
                    name: 'Lista mascotas',
                    extras: { operationId: 'lista', 'x-interno': 1 },
                    http: httpOf({
                        method: 'GET',
                        summary: 'Lista mascotas',
                        tags: ['mascotas'],
                        parameters: [{ name: 'limit', in: 'query', required: true, value: '10' }],
                    }),
                }),
            ],
        });

        expect(pathsOfDocument(ir)).toEqual({
            '/pets': {
                get: {
                    operationId: 'lista',
                    'x-interno': 1,
                    summary: 'Lista mascotas',
                    tags: ['mascotas'],
                    parameters: [
                        { name: 'limit', in: 'query', required: true, schema: {}, example: '10' },
                    ],
                },
            },
        });
    });

    it('writes no security for an operation that inherits, and an empty list for one without', () => {
        const ir = documentOf({
            operations: [
                operationOf({ http: httpOf({ path: '/a', security: null }) }),
                operationOf({ http: httpOf({ path: '/b', security: [] }) }),
                operationOf({
                    http: httpOf({ path: '/c', security: ['basicAuth'] }),
                }),
            ],
        });
        const paths = pathsOfDocument(ir);

        expect(paths['/a']).toEqual({ get: { operationId: 'getA' } });
        expect(paths['/b']).toEqual({ get: { operationId: 'getB', security: [] } });
        expect(paths['/c']).toEqual({
            get: { operationId: 'getC', security: [{ basicAuth: [] }] },
        });
    });

    it('writes what a parameter is for, when it says', () => {
        const ir = documentOf({
            operations: [
                operationOf({
                    http: httpOf({
                        parameters: [
                            {
                                name: 'a',
                                in: 'query',
                                required: false,
                                value: '',
                                description: 'Cuántas',
                            },
                            { name: 'b', in: 'query', required: false, value: '' },
                        ],
                    }),
                }),
            ],
        });

        expect(pathsOfDocument(ir)['/pets']).toEqual({
            get: {
                operationId: 'getPets',
                parameters: [
                    { name: 'a', in: 'query', description: 'Cuántas', schema: {} },
                    { name: 'b', in: 'query', schema: {} },
                ],
            },
        });
    });

    it('writes a query value as the server reads it', () => {
        const ir = documentOf({
            operations: [
                operationOf({
                    http: httpOf({
                        parameters: [
                            { name: 'q', in: 'query', required: true, value: 'a%20b+c%2B' },
                            { name: 'h', in: 'header', required: true, value: 'a%20b+c' },
                        ],
                    }),
                }),
            ],
        });

        expect(JSON.stringify(pathsOfDocument(ir))).toContain('"example":"a b c+"');
        expect(JSON.stringify(pathsOfDocument(ir))).toContain('"example":"a%20b+c"');
    });

    it('writes a path value as the server reads it, a `+` being one there', () => {
        const ir = documentOf({
            operations: [
                operationOf({
                    http: httpOf({
                        path: '/pets/{p}',
                        parameters: [
                            { name: 'p', in: 'path', required: true, value: 'grupo%2Fapi+x' },
                        ],
                    }),
                }),
            ],
        });

        expect(JSON.stringify(pathsOfDocument(ir))).toContain('"example":"grupo/api+x"');
    });
});
