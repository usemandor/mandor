import { ExactNumber } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { pathsOfDocument } from '../../../src/openapi/export/document-paths.js';
import { documentOf, httpOf, operationOf } from '../support/paths-document.js';

describe('the content the operations of the document carry', () => {
    it('writes the example a parameter carries, and nothing when it falls to the schema default', () => {
        const ir = documentOf({
            operations: [
                operationOf({
                    http: httpOf({
                        parameters: [
                            {
                                name: 'limit',
                                in: 'query',
                                required: false,
                                value: '',
                                schema: '{"type":"integer","default":10}',
                            },
                            { name: 'off', in: 'query', required: false, value: '' },
                        ],
                    }),
                }),
            ],
        });

        expect(pathsOfDocument(ir)['/pets']).toEqual({
            get: {
                operationId: 'getPets',
                summary: undefined,
                parameters: [
                    {
                        name: 'limit',
                        in: 'query',
                        schema: { type: 'integer', default: 10 },
                        example: '',
                    },
                    { name: 'off', in: 'query', schema: {} },
                ],
            },
        });
    });

    it('names the body example and the schema of the content it speaks', () => {
        const ir = documentOf({
            operations: [
                operationOf({
                    http: httpOf({
                        method: 'POST',
                        requestBody: {
                            contentType: 'application/json',
                            value: '{"a":1}',
                            schema: '{"type":"object"}',
                            required: false,
                        },
                    }),
                }),
            ],
        });

        expect(pathsOfDocument(ir)['/pets']).toEqual({
            post: {
                operationId: 'postPets',
                summary: undefined,
                requestBody: {
                    content: {
                        'application/json': {
                            schema: { type: 'object' },
                            example: { a: 1 },
                        },
                    },
                },
            },
        });
    });
});

describe('the example of a parameter beside its schema', () => {
    it.each<[string, string, unknown]>([
        ['{"type":"integer"}', '25', 25],
        ['{"type":"integer"}', '-3', -3],
        ['{"type":["integer","null"]}', '4', 4],
        ['{"type":"number"}', '1.5', 1.5],
        ['{"type":"boolean"}', 'true', true],
        ['{"type":"boolean"}', 'false', false],
        ['{"type":"integer"}', '007', '007'],
        ['{"type":"number"}', '1.0', '1.0'],
        ['{"type":"integer"}', '9223372036854775807', new ExactNumber('9223372036854775807')],
        ['{"type":"integer"}', '1.5', '1.5'],
        ['{"type":"boolean"}', 'yes', 'yes'],
        ['{"type":"string"}', '25', '25'],
    ])('writes under %s the text %s as %o', (schema, value, example) => {
        const ir = documentOf({
            operations: [
                operationOf({
                    http: httpOf({
                        parameters: [{ name: 'q', in: 'query', required: false, value, schema }],
                    }),
                }),
            ],
        });

        expect(pathsOfDocument(ir)['/pets']).toMatchObject({
            get: { parameters: [{ example }] },
        });
    });
});

describe('the example of a parameter left as a variable', () => {
    it('is none where the schema takes no such text', () => {
        const schema = '{"type":"integer"}';
        const ir = documentOf({
            operations: [
                operationOf({
                    http: httpOf({
                        parameters: [
                            { name: 'q', in: 'query', required: false, value: '{{page}}', schema },
                        ],
                    }),
                }),
            ],
        });

        expect(pathsOfDocument(ir)['/pets']).not.toHaveProperty('get.parameters.0.example');
    });
});

describe('the operationId two operations carry', () => {
    it('stays with the first, and the other takes the one its route spells', () => {
        const twin = operationOf({ extras: { operationId: 'list' } });
        const ir = documentOf({
            operations: [twin, { ...twin, http: httpOf({ path: '/others' }) }],
        });

        expect(pathsOfDocument(ir)['/pets']).toMatchObject({ get: { operationId: 'list' } });
        expect(pathsOfDocument(ir)['/others']).toMatchObject({ get: { operationId: 'getOthers' } });
    });
});
