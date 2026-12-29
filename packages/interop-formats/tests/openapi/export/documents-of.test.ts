import type { CollectionItem } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { documentsOf } from '../../../src/openapi/export/documents-of.js';

const REQUEST: CollectionItem = {
    kind: 'request',
    name: 'listaMascotas',
    tags: [],
    body: {
        method: 'GET',
        url: '{{baseUrl}}/pets',
        body: { type: 'none' },
        examples: [],
        settings: {
            timeoutMs: 30_000,
            followRedirects: true,
            maxRedirects: 5,
            validateTls: true,
        },
    },
};

describe('the OpenAPI document of a workspace', () => {
    it('is one OpenAPI 3.1 document, in a YAML file named after the workspace', () => {
        const files = documentsOf({
            name: 'Tienda de Mascotas',
            connections: [],
            environments: [],
            globals: [],
            docs: [],
            collections: [
                {
                    name: 'Tienda',
                    settings: { variables: [], headers: [] },
                    folders: [],
                    items: [REQUEST],
                },
            ],
        });

        expect(files.map((file) => file.path)).toEqual(['tienda-de-mascotas.yaml']);
        expect(files[0]?.document).toMatchObject({
            openapi: '3.1.0',
            info: { title: 'Tienda de Mascotas' },
            paths: { '/pets': { get: {} } },
        });
    });
});

describe('what a collection says of itself', () => {
    it('leaves with the tag of its own requests when the workspace is exported', () => {
        const [file] = documentsOf({
            name: 'Tienda',
            connections: [],
            environments: [],
            globals: [],
            docs: [],
            collections: [
                {
                    name: 'Pedidos',
                    settings: {
                        variables: [],
                        headers: [],
                        description: 'Los pedidos de la tienda.',
                    },
                    folders: [],
                    items: [REQUEST],
                },
                {
                    name: 'Clientes',
                    settings: { variables: [], headers: [] },
                    folders: [],
                    items: [],
                },
            ],
        });

        expect(file?.document).toMatchObject({
            tags: [{ name: 'Pedidos', description: 'Los pedidos de la tienda.' }],
        });
    });
});

describe('a saved answer under a name the app gave it', () => {
    it('is described by its status, never by that name', () => {
        const example = { name: 'Nuevo ejemplo', status: '201', contentType: '', body: 'ok' };
        const item: CollectionItem = {
            ...REQUEST,
            body: { ...REQUEST.body, examples: [example] },
        };
        const [file] = documentsOf({
            name: 'Tienda',
            connections: [],
            environments: [],
            globals: [],
            docs: [],
            givenExampleNames: ['New example', 'Nuevo ejemplo'],
            collections: [
                {
                    name: 'Tienda',
                    settings: { variables: [], headers: [] },
                    folders: [],
                    items: [item],
                },
            ],
        });

        expect(file?.document).toMatchObject({
            paths: { '/pets': { get: { responses: { '201': { description: 'Created' } } } } },
        });
    });
});
