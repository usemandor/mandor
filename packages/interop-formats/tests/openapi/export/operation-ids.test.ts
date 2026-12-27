import {
    documentYamlOf,
    workspaceToIr,
    type WorkspaceData,
    type WorkspaceFolderNode,
} from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { openapiFormat } from '../../../src/index.js';
import { parseOpenapiDocument } from '../../../src/openapi/document/parse-openapi-document.js';
import { irToDocument } from '../../../src/openapi/export/interop-to-document.js';
import { readBack } from '../../conformance/support/read-back.js';

function request(method: string, path: string, operationId?: string) {
    const url = `https://api.tienda.test${path}`;

    return {
        kind: 'request' as const,
        name: `${method} ${path}`,
        tags: [],
        body: { method, url, ...(operationId === undefined ? {} : { operationId }) },
    };
}

const WORKSPACE: WorkspaceData = {
    name: 'Tienda',
    connections: [],
    environments: [],
    globals: [],
    docs: [],
    collections: [
        {
            name: 'API',
            settings: { variables: [], headers: [] },
            folders: [],
            items: [
                request('GET', '/orders'),
                request('POST', '/token', 'getOrders'),
                request('PUT', '/token', 'getOrders'),
            ],
        },
    ],
};

/** The requests of a level and of the folders below it. */
function items(level: WorkspaceFolderNode): WorkspaceFolderNode['items'] {
    return [...level.items, ...level.folders.flatMap(items)];
}

describe('the operationId of each operation of a document', () => {
    it('is the one written, or else one its route spells, and no two are the same', async () => {
        const document = irToDocument(workspaceToIr(WORKSPACE));

        expect(document).toMatchObject({
            paths: {
                '/orders': { get: { operationId: 'getOrders2' } },
                '/token': {
                    post: { operationId: 'getOrders' },
                    put: { operationId: 'putToken' },
                },
            },
        });
        await expect(parseOpenapiDocument(documentYamlOf(document))).resolves.toBeTruthy();
    });

    it('is saved by the import only when the route does not spell it', async () => {
        const back = await readBack(openapiFormat, 'sync', WORKSPACE);
        const saved = back.collections
            .flatMap(items)
            .map(({ body }) => body)
            .filter((body) => 'operationId' in body);

        expect(saved).toHaveLength(2);
        expect(saved).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ method: 'GET', operationId: 'getOrders2' }),
                expect.objectContaining({ method: 'POST', operationId: 'getOrders' }),
            ]),
        );
    });
});
