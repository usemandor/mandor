import {
    collectionStore,
    exampleResource,
    itemResource,
    renameCollectionNode,
} from '@mandor/collections';
import { success, type Result } from '@mandor/ipc';
import { REQUEST_ITEM_KIND, type CollectionNode, type RequestExample } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
    editExample,
    saveExample,
} from '../../../../src/renderer/features/requests/lib/example-draft-write.js';
import {
    duplicateExample,
    removeExamples,
    renameExample,
} from '../../../../src/renderer/features/requests/lib/example-operations.js';
import { loadRequest } from '../../../../src/renderer/features/requests/lib/load-request.js';
import { moveExample } from '../../../../src/renderer/features/requests/lib/move-example.js';
import { openExampleAsRequest } from '../../../../src/renderer/features/requests/lib/open-example-as-request.js';
import { reloadRequest } from '../../../../src/renderer/features/requests/lib/reload-request.js';
import { saveResponseAsExample } from '../../../../src/renderer/features/requests/lib/save-response-as-example.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';
import { httpResponseWith } from '../../support/http-response.js';

const ITEM = itemResource('Local', 'local', 'shop/pedido');
const OTHER = itemResource('Local', 'local', 'shop/otro');
const EXAMPLE = exampleResource('Local', 'local', 'shop/pedido', 'Creado');

const CREATED: RequestExample = {
    body: '{}',
    contentType: 'application/json',
    name: 'Creado',
    status: '201',
};

const NODE: CollectionNode = {
    itemKind: REQUEST_ITEM_KIND,
    kind: 'item',
    name: 'pedido',
    path: 'shop/pedido',
    tags: [],
};

/** Everything that goes to the file of a request. */
const ASKED: [string, () => Promise<unknown>][] = [
    ['renaming an example', () => renameExample(EXAMPLE, 'Alta')],
    ['duplicating an example', () => duplicateExample(EXAMPLE, 'copia')],
    ['deleting an example', () => removeExamples([EXAMPLE])],
    ['moving an example', () => moveExample(EXAMPLE, OTHER)],
    ['keeping a response', () => saveResponseAsExample(ITEM, httpResponseWith())],
    [
        'saving an example',
        () => {
            editExample(EXAMPLE, { ...CREATED, status: '200' });

            return saveExample(EXAMPLE);
        },
    ],
    ['opening an example as a request', () => openExampleAsRequest(EXAMPLE)],
    ['opening the request', () => loadRequest(ITEM)],
    ['reading the request again', () => reloadRequest(ITEM)],
];

describe('what goes to the file of a request whose rename is on its way', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        requestsStore.getState().reset();
        shellStore.getState().reset();
        collectionStore.getState().reset();
        collectionStore.getState().setNodes([NODE], 'local');
        shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
        shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'local' });
        vi.spyOn(window.mandor.collections, 'tree').mockResolvedValue(success([NODE]));
        vi.spyOn(window.mandor.collections, 'writeItem').mockResolvedValue(success({}));
    });

    it.each(ASKED)('%s waits for the answer', async (_, ask) => {
        const readItem = vi.spyOn(window.mandor.collections, 'readItem').mockResolvedValue(
            success({
                examples: [CREATED],
                kind: REQUEST_ITEM_KIND,
                method: 'GET',
                name: 'pedido',
                url: '',
            }),
        );
        const renamed = Promise.withResolvers<Result<Record<string, never>>>();
        const renameItem = vi
            .spyOn(window.mandor.collections, 'renameItem')
            .mockReturnValue(renamed.promise);
        const renaming = renameCollectionNode('local', NODE, 'otro');

        await vi.waitFor(() => {
            expect(renameItem).toHaveBeenCalled();
        });

        const asked = ask();

        // Whatever it does before the file, keeping the secrets of an answer, is let happen.
        await new Promise((resolve) => setImmediate(resolve));
        expect(readItem).not.toHaveBeenCalled();
        renamed.resolve(success({}));

        await asked;
        await renaming;
        expect(readItem).toHaveBeenCalled();
    });
});
