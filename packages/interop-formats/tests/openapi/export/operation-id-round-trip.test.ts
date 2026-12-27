import type { WorkspaceData } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { openapiFormat } from '../../../src/index.js';
import { documentsOf } from '../../../src/openapi/export/documents-of.js';
import { readBack } from '../../conformance/support/read-back.js';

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
                {
                    kind: 'request',
                    name: 'List orders',
                    tags: [],
                    body: {
                        method: 'GET',
                        url: 'https://api.tienda.test/orders',
                        operationId: 'listOrders',
                    },
                },
            ],
        },
    ],
};

describe('the operationId a document brought', () => {
    it('is the one it leaves with, and stays so on the next round', async () => {
        const back = await readBack(openapiFormat, 'sync', WORKSPACE);
        const [file] = documentsOf(back);

        expect(file?.document).toMatchObject({
            paths: { '/orders': { get: { operationId: 'listOrders' } } },
        });
    });
});
