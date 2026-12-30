// What a request writes of an example that calls a shared response: every way of writing one
// either lands on the response or gives the request an example of its own. Reaches
// `settleShared` and the operations of an example, over `settle-shared`.

import { exampleResource } from '@mandor/collections';
import { failure } from '@mandor/ipc';
import { modelsStore } from '@mandor/models';
import { shellStore } from '@mandor/shell';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
    editExample,
    editExampleSchema,
    saveExample,
} from '../../../../src/renderer/features/requests/lib/example-draft-write.js';
import { acceptedExample } from '../../../../src/renderer/features/requests/lib/compare/accept-received.js';
import {
    duplicateExample,
    removeExamples,
    renameExample,
} from '../../../../src/renderer/features/requests/lib/example-operations.js';
import { moveExample } from '../../../../src/renderer/features/requests/lib/move-example.js';
import { openExample } from '../../../../src/renderer/features/requests/lib/open-example.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';
import {
    CREATED,
    DENIED,
    disk,
    ITEM,
    MISSING,
    OTHER_ITEM,
    OWN,
    responses,
    SHARED,
} from '../../support/shared-example.js';
import { httpResponseWith, textBody } from '../../support/http-response.js';

beforeEach(() => {
    modelsStore.getState().reset();
    modelsStore
        .getState()
        .setTree([
            { kind: 'response', name: 'Denied', path: 'Denied', status: '401', title: 'Denied' },
        ]);
});

describe('what is typed on a shared example', () => {
    it('lands on the shared response, the request keeping its call, and says so', async () => {
        const read = disk({ crear: [SHARED] });
        const { write } = responses();

        requestsStore.getState().setExampleDraft(DENIED, {
            example: { ...SHARED, body: '{"code":"no"}' },
        });

        await expect(saveExample(DENIED)).resolves.toBeNull();

        expect(write).toHaveBeenCalledWith(
            expect.objectContaining({ body: '{"code":"no"}', name: 'Denied', status: '401' }),
        );
        expect(read('crear')[0]?.$ref).toBe('Denied');
        expect(modelsStore.getState().notice).toEqual({ kind: 'written', name: 'Denied' });
    });

    it('takes a schema typed on the answer of a send to the shared response too', async () => {
        disk({ crear: [SHARED] });
        const { write } = responses();

        requestsStore.getState().setRequest(ITEM, {
            body: undefined,
            examples: [SHARED],
            headers: [],
            method: 'GET',
            name: 'crear',
            url: '',
        } as never);
        editExampleSchema(DENIED, '{"type":"object"}');
        await saveExample(DENIED);

        expect(write).toHaveBeenCalledWith(
            expect.objectContaining({ name: 'Denied', schema: '{"type":"object"}' }),
        );
    });

    it('takes what is accepted from a comparison to the shared response', async () => {
        const read = disk({ crear: [SHARED] });
        const { write } = responses();
        const came = httpResponseWith({ body: textBody('{"code":"gone"}'), status: 410 });

        editExample(DENIED, acceptedExample(SHARED, came));
        await saveExample(DENIED);

        expect(write).toHaveBeenCalledWith(
            expect.objectContaining({ body: '{"code":"gone"}', name: 'Denied', status: '410' }),
        );
        expect(read('crear')[0]?.$ref).toBe('Denied');
    });

    it('leaves the response alone when nothing of its answer changed', async () => {
        disk({ crear: [SHARED, OWN] });
        const { write } = responses();

        editExample(CREATED, { ...OWN, body: '{"a":1}' });
        await saveExample(CREATED);

        expect(write).not.toHaveBeenCalled();
    });

    it('keeps the file and the draft when the response refuses the write', async () => {
        const read = disk({ crear: [SHARED] });

        vi.spyOn(window.mandor.response, 'write').mockResolvedValue(failure('fs-write', 'no'));
        requestsStore.getState().setExampleDraft(DENIED, { example: { ...SHARED, body: 'x' } });

        await expect(saveExample(DENIED)).resolves.toBe('fs-write');

        expect(read('crear')).toEqual([SHARED]);
        expect(requestsStore.getState().exampleDrafts[DENIED]).toBeDefined();
    });

    it('makes the example its own when it now changes the request', async () => {
        const read = disk({ crear: [SHARED] });
        const { write } = responses();
        const changed = { ...SHARED, request: { query: [] } };

        requestsStore.getState().setExampleDraft(DENIED, { example: changed });
        await saveExample(DENIED);

        expect(write).not.toHaveBeenCalled();
        expect(read('crear')[0]?.$ref).toBeUndefined();
        expect(read('crear')[0]?.body).toBe(SHARED.body);
        expect(modelsStore.getState().notice).toEqual({ kind: 'detached', name: 'Denied' });
    });
});

describe('the operations of a shared example', () => {
    it('renames the shared response, for every request that calls it', async () => {
        disk({ crear: [SHARED] });
        const { rename, write } = responses();

        await expect(renameExample(DENIED, 'Sin permiso')).resolves.toBeNull();

        expect(rename).toHaveBeenCalledWith({
            name: 'Denied',
            to: 'Sin_permiso',
            workspaceId: 'local',
        });
        expect(write).not.toHaveBeenCalled();
        expect(window.mandor.collections.writeItem).not.toHaveBeenCalled();
        expect(modelsStore.getState().notice).toEqual({ kind: 'renamed', name: 'Sin_permiso' });
    });

    it('does not say it was renamed when disk refuses the name', async () => {
        disk({ crear: [SHARED] });
        responses();
        vi.spyOn(window.mandor.response, 'rename').mockResolvedValue(failure('fs-write', 'no'));

        await renameExample(DENIED, 'Sin permiso');

        expect(modelsStore.getState().notice).toBeNull();
    });

    it('gives one that calls a response nobody has a name of its own', async () => {
        const read = disk({ crear: [MISSING] });
        const { rename } = responses();
        const gone = exampleResource('Local', 'local', 'crear', 'Gone');

        await renameExample(gone, 'Perdido');

        expect(rename).not.toHaveBeenCalled();
        expect(read('crear')).toEqual([
            { body: '', contentType: 'application/json', name: 'Perdido', status: '200' },
        ]);
    });

    it('duplicates it as an example of its own, under a free name', async () => {
        const read = disk({ crear: [SHARED] });

        await duplicateExample(DENIED, 'copia');

        expect(read('crear')[1]).toEqual({
            body: SHARED.body,
            contentType: SHARED.contentType,
            name: 'Denied copia',
            status: '401',
        });
    });

    it('deletes only the call', async () => {
        const read = disk({ crear: [SHARED, OWN] });
        const responseBridge = responses();

        await removeExamples([DENIED]);

        expect(read('crear')).toEqual([OWN]);
        expect(responseBridge.delete).not.toHaveBeenCalled();
    });

    it('stays shared when it is carried to another request', async () => {
        const read = disk({ crear: [SHARED], listar: [] });
        const { write } = responses();

        await moveExample(DENIED, OTHER_ITEM);

        expect(read('listar')[0]?.$ref).toBe('Denied');
        expect(read('crear')).toEqual([]);
        expect(write).not.toHaveBeenCalled();
    });

    it('is not called twice by a request it is carried to that calls it already', async () => {
        const read = disk({ crear: [SHARED], listar: [SHARED] });

        await moveExample(DENIED, OTHER_ITEM);

        expect(read('listar')).toEqual([SHARED]);
        expect(read('crear')).toEqual([]);
    });

    it('opens in the tab of the response', () => {
        openExample(DENIED, { beside: false, preview: false, shared: 'Denied' });

        expect(JSON.stringify(shellStore.getState().grid)).toContain('"kind":"response"');
    });
});
