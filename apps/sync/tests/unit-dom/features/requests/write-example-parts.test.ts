import { collectionStore, exampleResource } from '@mandor/collections';
import { success } from '@mandor/ipc';
import { REQUEST_ITEM_KIND, type RequestExample } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
    duplicateExample,
    removeExamples,
} from '../../../../src/renderer/features/requests/lib/example-operations.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';

const CREATED = exampleResource('Local', 'local', 'crear-pedido', 'Creado');
const ROTO = exampleResource('Local', 'local', 'crear-pedido', 'Roto');

const EXAMPLES: RequestExample[] = [
    { body: '{}', contentType: 'application/json', name: 'Creado', status: '201' },
    { body: '', contentType: 'text/plain', name: 'Roto', status: '500' },
    { body: '', contentType: 'text/plain', name: 'Vacio', status: '204' },
];

type WriteCall = { fields?: { examples?: RequestExample[] } };

/** A file that keeps what was written to it, every call taking a turn, as the disk does. */
function diskWith(examples: RequestExample[]) {
    let held = examples;

    vi.spyOn(window.mandor.collections, 'readItem').mockImplementation(async () => {
        const seen = held;

        await Promise.resolve();

        return success({
            examples: seen,
            kind: REQUEST_ITEM_KIND,
            method: 'GET',
            name: 'crear pedido',
            url: '',
        });
    });

    const writeItem = vi
        .spyOn(window.mandor.collections, 'writeItem')
        .mockImplementation(async (request) => {
            await Promise.resolve();
            held = (request as WriteCall).fields?.examples ?? [];

            return success({});
        });

    return { names: () => held.map((each) => each.name), writeItem };
}

/** Each change reads what the one before it wrote, or the later write undoes the earlier. */
describe('two changes to the examples of a request asked for at once', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        requestsStore.getState().reset();
        shellStore.getState().reset();
        collectionStore.getState().reset();
        shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
        shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'local' });
    });

    it('keeps both removals', async () => {
        const disk = diskWith(EXAMPLES);

        await Promise.all([removeExamples([CREATED]), removeExamples([ROTO])]);

        expect(disk.names()).toEqual(['Vacio']);
    });

    it('keeps a copy and a removal', async () => {
        const disk = diskWith(EXAMPLES);

        await Promise.all([duplicateExample(CREATED, 'copy'), removeExamples([ROTO])]);

        expect(disk.names()).toEqual(['Creado', 'Creado copy', 'Vacio']);
    });

    it('goes on after a change that was refused, and after one that failed', async () => {
        const disk = diskWith(EXAMPLES);

        disk.writeItem
            .mockResolvedValueOnce({ error: { code: 'fs-write', message: 'no' }, ok: false })
            .mockRejectedValueOnce(new Error('the bridge is gone'));

        const settled = await Promise.allSettled([
            removeExamples([CREATED]),
            removeExamples([ROTO]),
            removeExamples([CREATED]),
        ]);

        expect(settled.map((each) => each.status)).toEqual(['fulfilled', 'rejected', 'fulfilled']);
        expect(disk.names()).toEqual(['Roto', 'Vacio']);
    });
});
