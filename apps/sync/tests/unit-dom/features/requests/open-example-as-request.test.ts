import { exampleResource, itemResource } from '@mandor/collections';
import { failure, success } from '@mandor/ipc';
import { REQUEST_ITEM_KIND, type SendableItem, type SendableOf } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { openExampleAsRequest } from '../../../../src/renderer/features/requests/lib/open-example-as-request.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';

const ITEM = itemResource('Local', 'local', 'crear-pedido');
const CREATED = exampleResource('Local', 'local', 'crear-pedido', 'Creado');

const REQUEST: SendableOf<'request'> = {
    kind: REQUEST_ITEM_KIND,
    body: { type: 'none' },
    examples: [
        {
            body: '{}',
            contentType: 'application/json',
            name: 'Creado',
            request: { query: [{ enabled: true, key: 'dry', value: '1' }] },
            status: '201',
        },
    ],
    headers: [],
    method: 'POST',
    name: 'crear pedido',
    pathParams: [],
    query: [],
    settings: { followRedirects: true, maxRedirects: 5, timeoutMs: 30000, validateTls: true },
    url: '/pedidos',
};

function looseRequests(): SendableItem[] {
    return Object.entries(requestsStore.getState().requests)
        .filter(([resource]) => resource.includes('/loose/'))
        .map(([, request]) => request);
}

describe('opening an example as a request', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        requestsStore.getState().reset();
        shellStore.getState().reset();
        shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
        shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'local' });
    });

    it('opens a request of its own with what the example changes laid over its parent', async () => {
        requestsStore.getState().beginRead(ITEM);
        requestsStore.getState().finishRead(ITEM, REQUEST);

        await openExampleAsRequest(CREATED);

        const [opened] = looseRequests();

        expect(looseRequests()).toHaveLength(1);
        expect(opened).toMatchObject({
            examples: [],
            method: 'POST',
            query: [{ enabled: true, key: 'dry', value: '1' }],
            url: '/pedidos',
        });
        expect(opened?.name).toBe('crear pedido — Creado');
    });

    it('reads the request of an example nobody opened, without keeping it', async () => {
        vi.spyOn(window.mandor.collections, 'readItem').mockResolvedValue(success(REQUEST));

        await openExampleAsRequest(CREATED);

        expect(looseRequests()).toMatchObject([{ method: 'POST', url: '/pedidos' }]);
        expect(requestsStore.getState().requests[ITEM]).toBeUndefined();
    });

    it('opens what the window shows of an example with changes not yet saved', async () => {
        const query = [{ enabled: true, key: 'dry', value: '2' }];

        requestsStore.getState().beginRead(ITEM);
        requestsStore.getState().finishRead(ITEM, REQUEST);
        requestsStore.getState().setExampleDraft(CREATED, {
            example: {
                body: '{}',
                contentType: '',
                name: 'Creado',
                request: { query },
                status: '201',
            },
        });

        await openExampleAsRequest(CREATED);

        expect(looseRequests()).toMatchObject([{ query }]);
    });

    it('answers why the request could not be read, and opens nothing', async () => {
        vi.spyOn(window.mandor.collections, 'readItem').mockResolvedValue(
            failure('fs-read', 'gone'),
        );

        expect(await openExampleAsRequest(CREATED)).toBe('fs-read');
        expect(looseRequests()).toEqual([]);
    });

    it('opens nothing for an example the request lost', async () => {
        requestsStore.getState().beginRead(ITEM);
        requestsStore.getState().finishRead(ITEM, { ...REQUEST, examples: [] });

        await openExampleAsRequest(CREATED);

        expect(looseRequests()).toEqual([]);
    });
});
