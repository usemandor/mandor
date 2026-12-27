import { documentYamlOf, type WorkspaceData } from '@mandor/interop-core';
import type { CollectionItem } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { openapiFormat } from '../../../src/index.js';
import { parseOpenapiDocument } from '../../../src/openapi/document/parse-openapi-document.js';
import { documentsOf } from '../../../src/openapi/export/documents-of.js';
import { readBack } from '../../conformance/support/read-back.js';

function request(name: string, url: string): CollectionItem {
    return { kind: 'request', name, tags: [], body: { method: 'GET', url } };
}

function environment(name: string, values: Record<string, string>) {
    return {
        id: name,
        name,
        variables: Object.entries(values).map(([key, value]) => ({
            name: key,
            value,
            enabled: true,
            secret: false,
        })),
    };
}

const WORKSPACE: WorkspaceData = {
    name: 'Tienda',
    connections: [],
    environments: [
        environment('Production', {
            apiUrl: 'https://api.tienda.test',
            authUrl: 'https://auth.tienda.test',
            scheme: 'https',
            host: 'files.tienda.test',
        }),
        environment('Local', {
            apiUrl: 'http://localhost:3000',
            authUrl: 'http://localhost:4000',
            scheme: 'http',
            host: 'localhost:5000',
        }),
    ],
    globals: [],
    docs: [],
    collections: [
        {
            name: 'API',
            settings: { variables: [], headers: [] },
            folders: [],
            items: [
                request('orders', '{{apiUrl}}/orders'),
                request('order', '{{apiUrl}}/orders/{{orderId}}'),
                request('token', '{{authUrl}}/token'),
                request('files', '{{scheme}}://{{host}}/files'),
                request('feed', 'https://partners.tienda.test/v1/feed'),
            ],
        },
    ],
};

function documentOf(workspace: WorkspaceData): Record<string, unknown> {
    const [file] = documentsOf(workspace);

    return file?.document ?? {};
}

type Operation = { servers?: unknown; parameters?: unknown };

function operationAt(document: Record<string, unknown>, path: string): Operation {
    const paths = document['paths'] as Record<string, { get?: Operation }>;

    return paths[path]?.get ?? {};
}

describe('the addresses of the requests in an OpenAPI document', () => {
    const document = documentOf(WORKSPACE);

    it('is a document a validator of the format accepts', async () => {
        await expect(parseOpenapiDocument(documentYamlOf(document))).resolves.toBeTruthy();
    });

    it('offers at the root one server per environment with the address most requests share', () => {
        expect(document['servers']).toEqual([
            { url: 'https://api.tienda.test', description: 'Production' },
            { url: 'http://localhost:3000', description: 'Local' },
        ]);
        expect(operationAt(document, '/orders').servers).toBeUndefined();
    });

    it('gives the operations that are sent elsewhere their own servers', () => {
        expect(operationAt(document, '/token').servers).toEqual([
            {
                url: 'https://auth.tienda.test',
                description: 'Production',
                'x-mandor-url': '{{authUrl}}',
            },
            {
                url: 'http://localhost:4000',
                description: 'Local',
                'x-mandor-url': '{{authUrl}}',
            },
        ]);
        expect(operationAt(document, '/files').servers).toEqual([
            {
                url: '{scheme}://{host}',
                description: 'Production',
                variables: {
                    scheme: { default: 'https' },
                    host: { default: 'files.tienda.test' },
                },
                'x-mandor-url': '{{scheme}}://{{host}}',
            },
            {
                url: '{scheme}://{host}',
                description: 'Local',
                variables: { scheme: { default: 'http' }, host: { default: 'localhost:5000' } },
                'x-mandor-url': '{{scheme}}://{{host}}',
            },
        ]);
        expect(operationAt(document, '/v1/feed').servers).toEqual([
            { url: 'https://partners.tienda.test', description: 'partners.tienda.test' },
        ]);
    });

    it('declares the variable of a path as a parameter of its operation', () => {
        expect(operationAt(document, '/orders/{orderId}').parameters).toEqual([
            {
                name: 'orderId',
                in: 'path',
                required: true,
                schema: { type: 'string' },
                example: '{{orderId}}',
            },
        ]);
    });

    /**
     * An import brings a collection, whose requests carry the address itself: the one of the first
     * environment. What it reads back is written the same again, with no drift on the next round.
     */
    it('reads back each request with its address, and writes it the same from then on', async () => {
        const back = await readBack(openapiFormat, 'sync', WORKSPACE);
        const first = documentOf(back);
        const again = await readBack(openapiFormat, 'sync', back);

        expect(first['servers']).toEqual([
            { url: 'https://api.tienda.test', description: 'api.tienda.test' },
        ]);
        expect(operationAt(first, '/token').servers).toEqual([
            { url: 'https://auth.tienda.test', description: 'auth.tienda.test' },
        ]);
        expect(operationAt(first, '/files').servers).toEqual([
            { url: 'https://files.tienda.test', description: 'files.tienda.test' },
        ]);
        expect(documentOf(again)).toEqual(first);
    });
});
