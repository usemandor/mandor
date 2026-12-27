import { describe, expect, it } from 'vitest';

import { pathsOfDocument } from '../../../src/openapi/export/document-paths.js';
import { documentOf, httpOf, operationOf } from '../support/paths-document.js';

describe('the responses the operations of the document show', () => {
    it('names an example that does not answer to its status by its own name', () => {
        const ir = documentOf({
            operations: [
                operationOf({
                    http: httpOf({
                        responses: [
                            {
                                name: 'mascota',
                                status: '200',
                                contentType: 'application/json',
                                body: '{"name":"Firulais"}',
                            },
                        ],
                    }),
                }),
            ],
        });

        expect(pathsOfDocument(ir)['/pets']).toEqual({
            get: {
                operationId: 'getPets',
                responses: {
                    '200': {
                        description: 'mascota',
                        content: {
                            'application/json': {
                                schema: {},
                                examples: { mascota: { value: { name: 'Firulais' } } },
                            },
                        },
                    },
                },
            },
        });
    });

    it('maps the named examples a status shows together', () => {
        const ir = documentOf({
            operations: [
                operationOf({
                    http: httpOf({
                        responses: [
                            {
                                name: '200',
                                status: '200',
                                contentType: 'application/json',
                                body: '{"name":"Firulais"}',
                            },
                            {
                                name: 'otra',
                                status: '200',
                                contentType: 'application/json',
                                body: '[]',
                            },
                        ],
                    }),
                }),
            ],
        });

        expect(pathsOfDocument(ir)['/pets']).toEqual({
            get: {
                operationId: 'getPets',
                responses: {
                    '200': {
                        description: 'OK',
                        content: {
                            'application/json': {
                                schema: {},
                                examples: {
                                    '200': { value: { name: 'Firulais' } },
                                    otra: { value: [] },
                                },
                            },
                        },
                    },
                },
            },
        });
    });

    it('writes a lone response as the example of its status, the named ones as a map', () => {
        const ir = documentOf({
            operations: [
                operationOf({
                    http: httpOf({
                        responses: [
                            {
                                name: '200',
                                status: '200',
                                contentType: 'application/json',
                                body: '[]',
                            },
                        ],
                    }),
                }),
                operationOf({
                    name: 'muestra',
                    channel: '/mascotas/{petId}',
                    http: {
                        ...httpOf({ path: '/mascotas/{petId}' }),
                        responses: [
                            {
                                name: 'mascota',
                                status: '200',
                                contentType: 'application/json',
                                body: '{"name":"Firulais"}',
                            },
                        ],
                    },
                }),
            ],
        });
        const paths = pathsOfDocument(ir);

        expect(paths['/pets']).toEqual({
            get: {
                operationId: 'getPets',
                summary: undefined,
                responses: {
                    '200': {
                        description: 'OK',
                        content: { 'application/json': { schema: {}, example: [] } },
                    },
                },
            },
        });
        expect(paths['/mascotas/{petId}']).toEqual({
            get: {
                operationId: 'getMascotasByPetId',
                summary: undefined,
                parameters: [
                    { name: 'petId', in: 'path', required: true, schema: { type: 'string' } },
                ],
                responses: {
                    '200': {
                        description: 'mascota',
                        content: {
                            'application/json': {
                                schema: {},
                                examples: { mascota: { value: { name: 'Firulais' } } },
                            },
                        },
                    },
                },
            },
        });
    });
});

describe('what a response says of itself', () => {
    const answer = { contentType: 'application/json', body: '{}' };

    function described(...responses: { name: string; status: string }[]) {
        const ir = documentOf({
            operations: [
                operationOf({
                    http: httpOf({
                        responses: responses.map((response) => ({ ...answer, ...response })),
                    }),
                }),
            ],
        });

        return pathsOfDocument(ir)['/pets'];
    }

    it('is the name of its example when it has one of its own', () => {
        expect(described({ name: 'Order placed', status: '201' })).toMatchObject({
            get: { responses: { '201': { description: 'Order placed' } } },
        });
    });

    it('joins the names of its answers when somebody named every one', () => {
        expect(
            described({ name: 'one', status: '200' }, { name: 'two', status: '200' }),
        ).toMatchObject({ get: { responses: { '200': { description: 'one; two' } } } });
        expect(
            described({ name: 'one', status: '200' }, { name: '200', status: '200' }),
        ).toMatchObject({ get: { responses: { '200': { description: 'OK' } } } });
    });

    it('takes for no name the one the app gives an answer it keeps', () => {
        expect(
            described({ name: '200 OK', status: '200' }, { name: '200 OK (2)', status: '200' }),
        ).toMatchObject({ get: { responses: { '200': { description: 'OK' } } } });
    });

    it('is the phrase of its status when no example names it', () => {
        expect(described({ name: '201', status: '201' })).toMatchObject({
            get: { responses: { '201': { description: 'Created' } } },
        });
        expect(described({ name: '', status: '404' })).toMatchObject({
            get: { responses: { '404': { description: 'Not Found' } } },
        });
        expect(described({ name: 'default', status: '' })).toMatchObject({
            get: { responses: { default: { description: 'Any other response' } } },
        });
    });
});
