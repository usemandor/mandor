import { collectionStore, exampleResource, itemResource } from '@mandor/collections';
import { success, type ErrorCode } from '@mandor/ipc';
import { GRAPHQL_REQUEST_ITEM_KIND, REQUEST_ITEM_KIND, type RequestExample } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
    editExample,
    saveExample,
} from '../../../../src/renderer/features/requests/lib/example-draft-write.js';
import {
    duplicateExample,
    newExample,
    removeExamples,
    renameExample,
} from '../../../../src/renderer/features/requests/lib/example-operations.js';
import { moveExample } from '../../../../src/renderer/features/requests/lib/move-example.js';
import { saveResponseAsExample } from '../../../../src/renderer/features/requests/lib/save-response-as-example.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';
import { httpResponseWith, textBody } from '../../support/http-response.js';

const ITEM = itemResource('Local', 'local', 'crear');
const OTHER = itemResource('Local', 'local', 'listar');
const CREATED = exampleResource('Local', 'local', 'crear', 'Creado');
const EXAMPLE: RequestExample = {
    body: '{}',
    contentType: 'application/json',
    name: 'Creado',
    status: '201',
};

/** Every way the window writes the examples of a request. */
const WRITERS: [string, () => Promise<ErrorCode | null>][] = [
    [
        'keeping a response',
        () => saveResponseAsExample(ITEM, httpResponseWith({ body: textBody('{}') })),
    ],
    ['a new example', () => newExample(ITEM, 'Nuevo')],
    ['a copy', () => duplicateExample(CREATED, 'copia')],
    ['a rename', () => renameExample(CREATED, 'Otro')],
    ['a removal', () => removeExamples([CREATED])],
    [
        'an edit',
        () => {
            editExample(CREATED, { ...EXAMPLE, status: '200' });

            return saveExample(CREATED);
        },
    ],
    ['a move', () => moveExample(CREATED, OTHER)],
];

describe.each([REQUEST_ITEM_KIND, GRAPHQL_REQUEST_ITEM_KIND])(
    'the kind of a %s whose examples are written',
    (kind) => {
        beforeEach(() => {
            vi.restoreAllMocks();
            requestsStore.getState().reset();
            shellStore.getState().reset();
            collectionStore.getState().reset();
            shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
            shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'local' });
            vi.spyOn(window.mandor.collections, 'readItem').mockImplementation(({ path }) =>
                Promise.resolve(
                    success({
                        examples: path === 'crear' ? [EXAMPLE] : [],
                        kind,
                        name: path,
                        url: '',
                        ...(kind === GRAPHQL_REQUEST_ITEM_KIND
                            ? { graphql: { query: '', variables: '' } }
                            : { method: 'GET' }),
                    }),
                ),
            );
        });

        it.each(WRITERS)('stays as the file has it after %s', async (_, write) => {
            const writeItem = vi
                .spyOn(window.mandor.collections, 'writeItem')
                .mockResolvedValue(success({}));

            await expect(write()).resolves.toBeNull();

            const kinds = writeItem.mock.calls.map(([call]) => call.fields.kind);

            expect(kinds.length).toBeGreaterThan(0);
            expect(kinds.filter((each) => each !== kind)).toEqual([]);
        });
    },
);
