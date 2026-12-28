import { failure, success, type Result } from '@mandor/ipc';
import { bridge, createPendingWrites, onceOnDisk, shellStore } from '@mandor/shell';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { collectionStore } from '../src/collection-store.js';
import { createCollectionNode } from '../src/lib/create-collection-node.js';
import { readItemFile, writeItemFile } from '../src/lib/item-file.js';
import { nodeAt } from '../src/lib/node-at.js';
import { placeCollectionNodes } from '../src/lib/place-collection-nodes.js';
import { removeCollectionNodes } from '../src/lib/remove-collection-nodes.js';
import { renameCollectionNode } from '../src/lib/rename-collection-node.js';

import { TWO_FOLDERS } from './support/two-folders.js';

const WORKSPACE = 'events';
const FROM = 'pedidos/pedido-creado';
const TO = 'envios/pedido-creado';
const FIELDS = { kind: 'message', name: 'Pedido creado' };

/** A write main has not answered. */
function held<T>() {
    const answer = Promise.withResolvers<Result<T>>();

    return {
        promise: answer.promise,
        take: (value: T): void => {
            answer.resolve(success(value));
        },
        refuse: (): void => {
            answer.resolve(failure('fs-write', 'no'));
        },
    };
}

function nodes() {
    const found = nodeAt(TWO_FOLDERS, FROM);

    return found === null ? [] : [found];
}

function reads() {
    return vi.spyOn(bridge.collections, 'readItem').mockResolvedValue(success(FIELDS));
}

function read(path: string) {
    return readItemFile({ path, workspaceId: WORKSPACE });
}

function move() {
    return placeCollectionNodes(WORKSPACE, nodes(), { parent: 'envios', before: null });
}

beforeEach(() => {
    vi.restoreAllMocks();
    collectionStore.getState().reset();
    // A read of the tree brings nodes of its own each time.
    collectionStore.getState().setNodes(structuredClone(TWO_FOLDERS), WORKSPACE);
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local APIs', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: WORKSPACE });
    vi.spyOn(bridge.collections, 'tree').mockImplementation(() =>
        Promise.resolve(success(structuredClone(TWO_FOLDERS))),
    );
});

describe('reading and writing the file of an item behind the tree', () => {
    it('goes at once when nothing on its way touches it', async () => {
        const readItem = reads();
        const asked = read(FROM);

        expect(readItem).toHaveBeenCalledTimes(1);
        await expect(asked).resolves.toEqual(success(FIELDS));
    });

    it('waits for the folder it is in to be filed, and for nothing of another workspace', async () => {
        const made = held<string>();
        const create = vi.spyOn(bridge.collections, 'create').mockReturnValue(made.promise);
        const readItem = reads();
        const making = createCollectionNode(WORKSPACE, {
            itemKind: null,
            name: 'New folder',
            parent: 'pedidos',
        });
        const path = `pedidos/${create.mock.calls[0]?.[0].id ?? (await sentId(create))}`;
        const asked = read(`${path}/dentro`);

        await readItemFile({ path: `${path}/dentro`, workspaceId: 'other' });
        expect(readItem).toHaveBeenCalledTimes(1);

        made.take(path);
        await Promise.all([making, asked]);

        expect(readItem).toHaveBeenLastCalledWith({
            path: `${path}/dentro`,
            workspaceId: WORKSPACE,
        });
    });

    it('follows a move on its way to where the item lands', async () => {
        const moving = held<Record<string, never>>();
        const sent = vi.spyOn(bridge.collections, 'move').mockReturnValue(moving.promise);
        const readItem = reads();
        const gesture = move();

        await vi.waitFor(() => {
            expect(sent).toHaveBeenCalled();
        });

        const asked = read(FROM);

        expect(readItem).not.toHaveBeenCalled();
        moving.take({});
        await Promise.all([gesture, asked]);

        expect(readItem).toHaveBeenCalledExactlyOnceWith({ path: TO, workspaceId: WORKSPACE });
    });

    it('stays where it was when the move is refused', async () => {
        const moving = held<Record<string, never>>();
        const sent = vi.spyOn(bridge.collections, 'move').mockReturnValue(moving.promise);
        const readItem = reads();
        const gesture = move();

        await vi.waitFor(() => {
            expect(sent).toHaveBeenCalled();
        });

        const before = read(FROM);
        const after = read(TO);

        moving.refuse();

        await expect(after).resolves.toBeNull();
        await Promise.all([gesture, before]);
        expect(readItem).toHaveBeenCalledExactlyOnceWith({ path: FROM, workspaceId: WORKSPACE });
    });

    it('does nothing to what was taken away', async () => {
        const removing = held<Record<string, never>>();
        const sent = vi.spyOn(bridge.collections, 'delete').mockReturnValue(removing.promise);
        const writeItem = vi.spyOn(bridge.collections, 'writeItem').mockResolvedValue(success({}));
        const gesture = removeCollectionNodes(WORKSPACE, nodes());

        await vi.waitFor(() => {
            expect(sent).toHaveBeenCalled();
        });

        const asked = writeItemFile({ fields: FIELDS, path: FROM, workspaceId: WORKSPACE });

        removing.take({});

        await expect(asked).resolves.toBeNull();
        await gesture;
        expect(writeItem).not.toHaveBeenCalled();
    });

    it('writes after a rename of the same file, never across it', async () => {
        const renaming = held<Record<string, never>>();
        const sent = vi.spyOn(bridge.collections, 'renameItem').mockReturnValue(renaming.promise);
        const writeItem = vi.spyOn(bridge.collections, 'writeItem').mockResolvedValue(success({}));
        const [node] = nodes();
        const gesture = node && renameCollectionNode(WORKSPACE, node, 'Otro');

        await vi.waitFor(() => {
            expect(sent).toHaveBeenCalled();
        });

        const asked = writeItemFile({ fields: FIELDS, path: FROM, workspaceId: WORKSPACE });

        expect(writeItem).not.toHaveBeenCalled();
        renaming.take({});
        await Promise.all([gesture, asked]);

        expect(writeItem).toHaveBeenCalledTimes(1);
    });

    /**
     * The move waits for what was typed before it goes, so what was typed cannot wait for the
     * move: it lands where the item still is.
     */
    it('lets a move that is still queued wait for what is typed, without waiting for it', async () => {
        const first = held<Record<string, never>>();
        const order: string[] = [];
        const typed = createPendingWrites<string, string>(async (path) => {
            await writeItemFile({ fields: FIELDS, path, workspaceId: WORKSPACE });
        });

        vi.spyOn(bridge.collections, 'renameItem').mockReturnValue(first.promise);
        vi.spyOn(bridge.collections, 'move').mockImplementation(() => {
            order.push('move');

            return Promise.resolve(success({}));
        });
        vi.spyOn(bridge.collections, 'writeItem').mockImplementation(({ path }) => {
            order.push(`write ${path}`);

            return Promise.resolve(success({}));
        });

        const ahead = nodeAt(TWO_FOLDERS, 'envios/envio-creado');
        const renaming = ahead && renameCollectionNode(WORKSPACE, ahead, 'Otro');
        const moving = move();

        typed.schedule(FROM, 'typed');
        first.take({});
        await Promise.all([renaming, moving]);

        expect(order).toEqual([`write ${FROM}`, 'move']);
    });

    it('answers nothing for a folder main never filed', async () => {
        const made = held<string>();
        const create = vi.spyOn(bridge.collections, 'create').mockReturnValue(made.promise);
        const work = vi.fn(() => Promise.resolve('done'));
        const making = createCollectionNode(WORKSPACE, {
            itemKind: null,
            name: 'New folder',
            parent: '',
        });
        const asked = onceOnDisk(WORKSPACE, await sentId(create), work);

        made.refuse();

        await expect(asked).resolves.toBeNull();
        await making;
        expect(work).not.toHaveBeenCalled();
    });
});

async function sentId(create: { mock: { calls: [{ id?: string | undefined }][] } }) {
    await vi.waitFor(() => {
        expect(create.mock.calls).toHaveLength(1);
    });

    return create.mock.calls[0]?.[0].id ?? '';
}
