import { collectionStore } from '@mandor/collections';
import { describe, expect, it, vi } from 'vitest';

import { subscribeExampleTitles } from '../../../../src/renderer/features/requests/lib/subscribe-example-titles.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';

describe('what tells the tab of an example to read its title again', () => {
    it('is a change of its request or of the tree, until it is let go', () => {
        const told = vi.fn();
        const stop = subscribeExampleTitles(told);

        requestsStore.getState().beginRead('mandor://local/local/item/crear-pedido');
        requestsStore.getState().finishRead('mandor://local/local/item/crear-pedido', {
            kind: 'request',
            body: { type: 'none' },
            examples: [],
            headers: [],
            method: 'GET',
            name: 'crear pedido',
            pathParams: [],
            query: [],
            settings: {
                followRedirects: true,
                maxRedirects: 5,
                timeoutMs: 30000,
                validateTls: true,
            },
            url: '',
        });
        const afterRequest = told.mock.calls.length;

        collectionStore.getState().setNodes([], 'local');

        expect(afterRequest).toBeGreaterThan(0);
        expect(told.mock.calls.length).toBeGreaterThan(afterRequest);

        stop();
        told.mockClear();
        collectionStore.getState().setNodes([], 'other');

        expect(told).not.toHaveBeenCalled();
    });
});
