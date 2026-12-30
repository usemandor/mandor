// Moving the answer of an example to a shared response and back. Reaches `shareExample`,
// `detachExample`, `example-on-disk` and `draw-examples`.

import { collectionStore } from '@mandor/collections';
import { failure, success } from '@mandor/ipc';
import { modelsStore } from '@mandor/models';
import { REQUEST_ITEM_KIND, type CollectionNode } from '@mandor/schema';
import { selectOpenResources, shellStore } from '@mandor/shell';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { detachExample } from '../../../../src/renderer/features/requests/lib/detach-example.js';
import { shareExample } from '../../../../src/renderer/features/requests/lib/share-example.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';
import { CREATED, DENIED, disk, OWN, responses, SHARED } from '../../support/shared-example.js';

/** Puts a tab of the grid on a resource. */
function openTab(resource: string): void {
    const shell = shellStore.getState();

    shell.openTab(shell.activeGroupId, { id: `tab-${resource}`, kind: 'example', resource });
}

beforeEach(() => {
    vi.restoreAllMocks();
    modelsStore.getState().reset();
    collectionStore.getState().reset();
    requestsStore.getState().clearExampleDraft(CREATED);
    shellStore.getState().reset();
});

describe('sharing an example (shareExample)', () => {
    it('makes a response of its answer and leaves the request calling it', async () => {
        const read = disk({ crear: [OWN] });
        const { create } = responses();

        await expect(shareExample(CREATED)).resolves.toEqual({ kind: 'done' });

        expect(create).toHaveBeenCalledWith({
            body: '{}',
            contentType: 'application/json',
            folder: '',
            name: 'Creado',
            status: '201',
            workspaceId: 'local',
        });
        expect(read('crear')[0]?.$ref).toBe('Creado');
    });

    it('takes along what was typed and not saved', async () => {
        disk({ crear: [OWN] });
        const { create } = responses();

        requestsStore.getState().setExampleDraft(CREATED, { example: { ...OWN, body: '[]' } });
        await shareExample(CREATED);

        expect(create).toHaveBeenCalledWith(expect.objectContaining({ body: '[]' }));
    });

    it('does not share one that changes the request, which a response cannot say', async () => {
        const read = disk({ crear: [{ ...OWN, request: { query: [] } }] });
        const { create } = responses();

        await expect(shareExample(CREATED)).resolves.toEqual({ kind: 'changesRequest' });

        expect(create).not.toHaveBeenCalled();
        expect(read('crear')[0]?.$ref).toBeUndefined();
    });

    it('leaves the example as it was when the response cannot be made', async () => {
        const read = disk({ crear: [OWN] });

        vi.spyOn(window.mandor.response, 'create').mockResolvedValue(failure('fs-write', 'no'));
        await shareExample(CREATED);

        expect(read('crear')).toEqual([OWN]);
    });

    it('takes the response back when the request cannot call it', async () => {
        disk({ crear: [OWN] });
        const responseBridge = responses();

        vi.spyOn(window.mandor.collections, 'writeItem').mockResolvedValue(
            failure('fs-write', 'no'),
        );

        await expect(shareExample(CREATED)).resolves.toEqual({
            code: 'fs-write',
            kind: 'refused',
        });
        expect(responseBridge.delete).toHaveBeenCalledWith({
            name: 'Creado',
            workspaceId: 'local',
        });
        expect(modelsStore.getState().answers).toEqual({});
    });

    it('keeps the example and says the response stayed when it cannot be taken back', async () => {
        const read = disk({ crear: [OWN] });

        responses();
        vi.spyOn(window.mandor.collections, 'writeItem').mockResolvedValue(
            failure('fs-write', 'no'),
        );
        vi.spyOn(window.mandor.response, 'delete').mockResolvedValue(failure('fs-write', 'no'));

        await expect(shareExample(CREATED)).resolves.toEqual({ kind: 'left', name: 'Creado' });

        expect(read('crear')).toEqual([OWN]);
    });

    it('holds nothing of a response nobody has open', async () => {
        disk({ crear: [OWN] });
        responses();
        await shareExample(CREATED);

        expect(modelsStore.getState().answers).toEqual({});
    });

    it('shows what the response answers in the tab that follows it, before disk is read', async () => {
        disk({ crear: [OWN] });
        openTab(CREATED);
        await shareExample(CREATED);

        const [resource] = selectOpenResources(shellStore.getState());

        expect(modelsStore.getState().answers[String(resource)]).toMatchObject({
            body: '{}',
            status: '201',
        });
    });

    it('moves the tab that showed the example to the response', async () => {
        disk({ crear: [OWN] });
        openTab(CREATED);
        await shareExample(CREATED);

        expect(selectOpenResources(shellStore.getState())).toEqual([
            expect.stringMatching(/\/response\/Creado$/u),
        ]);
    });

    it('leaves alone the tab of another example whose name starts alike', async () => {
        disk({ crear: [OWN] });
        openTab(`${CREATED}-2`);
        await shareExample(CREATED);

        expect(selectOpenResources(shellStore.getState())).toEqual([`${CREATED}-2`]);
    });
});

describe('detaching a shared example (detachExample)', () => {
    it('gives the request the answer as its own and leaves the response', async () => {
        const read = disk({ crear: [SHARED] });
        const responseBridge = responses();

        await expect(detachExample(DENIED, 'Denied')).resolves.toBeNull();

        expect(read('crear')).toEqual([
            {
                body: SHARED.body,
                contentType: SHARED.contentType,
                name: 'Denied',
                status: '401',
            },
        ]);
        expect(responseBridge.delete).not.toHaveBeenCalled();
    });
});

describe('the row of the example while disk is being written', () => {
    function tree(shared: boolean): CollectionNode[] {
        const example = { key: 'Creado', name: 'Creado', ...(shared && { shared }) };
        const item = {
            examples: [shared ? { ...example, key: 'Denied', name: 'Denied' } : example],
            itemKind: REQUEST_ITEM_KIND,
            kind: 'item' as const,
            name: 'crear',
            path: 'crear',
            tags: [],
        };

        return [item];
    }

    function drawn(): boolean | undefined {
        const [node] = collectionStore.getState().nodes;

        return node?.kind === 'item' ? node.examples?.[0]?.shared : undefined;
    }

    /** The window holds the tree disk has, and reads that one again. */
    function held(shared: boolean): void {
        collectionStore.getState().setNodes(tree(shared), 'local');
        vi.spyOn(window.mandor.collections, 'tree').mockResolvedValue(success(tree(shared)));
    }

    /** A call to the bridge that answers when the test says so. */
    function gate<T>() {
        let release: (value: T) => void = () => undefined;
        const answer = new Promise<T>((resolve) => {
            release = resolve;
        });

        return {
            answer,
            release: (value: T) => {
                release(value);
            },
        };
    }

    it('wears the link before the response is made, and loses it if it cannot be', async () => {
        const made = gate<ReturnType<typeof failure>>();

        disk({ crear: [OWN] });
        held(false);
        vi.spyOn(window.mandor.response, 'create').mockReturnValue(made.answer);

        const sharing = shareExample(CREATED);

        await vi.waitFor(() => {
            expect(drawn()).toBe(true);
        });
        made.release(failure('fs-write', 'no'));
        await sharing;

        expect(drawn()).toBeUndefined();
    });

    it('drops the link before the request is written, and gets it back if it is refused', async () => {
        const written = gate<ReturnType<typeof failure>>();

        disk({ crear: [SHARED] });
        held(true);
        vi.spyOn(window.mandor.collections, 'writeItem').mockReturnValue(written.answer);

        const detaching = detachExample(DENIED, 'Denied');

        expect(drawn()).toBeUndefined();

        written.release(failure('fs-write', 'no'));
        await expect(detaching).resolves.toBe('fs-write');

        expect(drawn()).toBe(true);
    });
});
