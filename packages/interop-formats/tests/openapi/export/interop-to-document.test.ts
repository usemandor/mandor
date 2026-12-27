import { describe, expect, it } from 'vitest';

import { irToDocument } from '../../../src/openapi/export/interop-to-document.js';
import { documentOf } from '../support/interop-document.js';
import { documentOf as pathsDocumentOf, httpOf, operationOf } from '../support/paths-document.js';

describe('the model as the OpenAPI 3.1 document it describes', () => {
    it('declares the version, the title and the paths the operations ask for', () => {
        expect(irToDocument(documentOf())).toEqual({
            openapi: '3.1.0',
            info: { title: 'Pasarela', version: '1.0.0' },
            paths: {},
        });
    });

    it('writes the version the model gives, and 1.0.0 when it gives none', () => {
        expect(irToDocument(documentOf({ version: '2.4.0' }))).toMatchObject({
            info: { title: 'Pasarela', version: '2.4.0' },
        });
        expect(irToDocument(documentOf())).toMatchObject({ info: { version: '1.0.0' } });
    });

    it('says what the document says of itself, between the title and the version', () => {
        expect(irToDocument(documentOf({ description: 'Todo lo de la tienda.' }))).toMatchObject({
            info: { title: 'Pasarela', description: 'Todo lo de la tienda.', version: '1.0.0' },
        });
    });

    it('unfolds the servers, the security and the schemes when the model speaks them', () => {
        const ir = documentOf({
            servers: [
                {
                    name: 'Produccion',
                    url: 'https://api.ejemplo.com/v1',
                    protocol: 'https',
                    security: [],
                    variables: {},
                    extras: {},
                },
            ],
            security: { bearerAuth: { type: 'http', extras: { scheme: 'bearer' } } },
            defaultSecurity: ['bearerAuth'],
            operations: [
                {
                    name: 'listaMascotas',
                    channel: '/pets',
                    direction: 'outgoing',
                    security: [],
                    http: {
                        method: 'GET',
                        path: '/pets',
                        tags: [],
                        parameters: [],
                        responses: [],
                        security: null,
                    },
                    extras: {},
                },
            ],
        });

        expect(irToDocument(ir)).toEqual({
            openapi: '3.1.0',
            info: { title: 'Pasarela', version: '1.0.0' },
            servers: [{ url: 'https://api.ejemplo.com/v1', description: 'Produccion' }],
            security: [{ bearerAuth: [] }],
            paths: { '/pets': { get: { operationId: 'getPets' } } },
            components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer' } } },
        });
    });
});

describe('the version of the document the model describes', () => {
    it('is 3.2.0 when an operation it writes is a QUERY, the one method 3.1 cannot say', () => {
        const ir = pathsDocumentOf({
            operations: [
                operationOf({ http: httpOf({ method: 'GET' }) }),
                operationOf({ name: 'busca', http: httpOf({ method: 'QUERY', path: '/search' }) }),
            ],
        });
        const document = irToDocument(ir);

        expect(document['openapi']).toBe('3.2.0');
        expect(document['paths']).toHaveProperty(['/search', 'query']);
    });

    it('stays 3.1.0 when no operation is a QUERY', () => {
        const ir = pathsDocumentOf({ operations: [operationOf()] });

        expect(irToDocument(ir)['openapi']).toBe('3.1.0');
    });

    it('goes by what was written: a QUERY the document did not take asks nothing', () => {
        const ir = pathsDocumentOf({
            operations: [operationOf({ http: httpOf({ method: 'PROPFIND' }) }), operationOf()],
        });

        expect(irToDocument(ir)['openapi']).toBe('3.1.0');
    });
});
