import { success } from '@mandor/ipc';
import type { CollectionNode } from '@mandor/schema';
import { bridge, followingMoves, onceOnDisk, shellStore } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { collectionStore } from '../src/collection-store.js';
import { readItemFile } from '../src/lib/item-file.js';
import { nodeAt } from '../src/lib/node-at.js';
import { placeCollectionNodes } from '../src/lib/place-collection-nodes.js';
import { applyTreeChange } from '../src/lib/tree-change.js';
import { followedStep } from '../src/lib/tree-writes.js';

import { TWO_FOLDERS } from './support/two-folders.js';

const WORKSPACE = 'events';
const FROM = 'pedidos/pedido-creado';
const TO = 'envios/pedido-creado';
const FILE = { kind: 'message', name: 'Pedido creado' };

let disk: CollectionNode[] = TWO_FOLDERS;

function moved(from: string, to: string, parent: string): CollectionNode[] {
    return applyTreeChange(disk, { kind: 'place', from, to, parent, before: null });
}

function move(from: string, parent: string): Promise<void> {
    const node = nodeAt(disk, from);

    return placeCollectionNodes(WORKSPACE, node === null ? [] : [node], { parent, before: null });
}

function reads() {
    return vi.spyOn(bridge.collections, 'readItem').mockResolvedValue(success(FILE));
}

async function pathRead(path: string): Promise<string | undefined> {
    const readItem = reads();

    await readItemFile({ path, workspaceId: WORKSPACE });

    return readItem.mock.lastCall?.[0].path;
}

beforeEach(() => {
    vi.restoreAllMocks();
    disk = structuredClone(TWO_FOLDERS);
    collectionStore.getState().reset();
    collectionStore.getState().setNodes(disk, WORKSPACE);
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local APIs', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: WORKSPACE });
    vi.spyOn(bridge.collections, 'tree').mockImplementation(() => Promise.resolve(success(disk)));
    vi.spyOn(bridge.collections, 'move').mockImplementation(({ from, to }) => {
        const name = from.slice(from.lastIndexOf('/') + 1);

        disk = moved(from, to.endsWith(`/${name}`) ? to : `${to}/${name}`, to.split('/')[0] ?? '');

        return Promise.resolve(success({}));
    });
});

describe('a path asked for before a move that main already answered', () => {
    // Somebody has the path in hand from before the move, waiting for their turn.
    let turn = Promise.withResolvers<undefined>();

    beforeEach(() => {
        turn = Promise.withResolvers<undefined>();
        void followingMoves(() => turn.promise);
    });

    afterEach(() => {
        turn.resolve(undefined);
    });

    it('is read and written where the item is now', async () => {
        await move(FROM, 'envios');

        await expect(pathRead(FROM)).resolves.toBe(TO);
        await expect(pathRead(TO)).resolves.toBe(TO);
    });

    it('goes along every move made since, there and back', async () => {
        await move(FROM, 'envios');
        await move(TO, 'pedidos');

        await expect(pathRead(FROM)).resolves.toBe(FROM);
        await expect(pathRead(TO)).resolves.toBe(FROM);
    });

    it('stays where something is at that path again', async () => {
        await move(FROM, 'envios');
        // It came back from outside the window, as a sync brings it: the tree holds both.
        disk = structuredClone(TWO_FOLDERS);
        collectionStore.getState().setNodes(disk, WORKSPACE);

        await expect(pathRead(FROM)).resolves.toBe(FROM);
    });

    it('is left alone for good once another thing is made there', async () => {
        const node = nodeAt(disk, FROM);

        if (node === null) {
            throw new Error('the message is not in the tree');
        }

        await move(FROM, 'envios');

        const { step } = followedStep(WORKSPACE, {
            change: { kind: 'add', parent: 'pedidos', node },
            write: () => Promise.resolve(success({})),
        });
        const work = vi.fn((path: string) => Promise.resolve(path));
        // Asked at once, before any read brings the new thing.
        const asked = onceOnDisk(WORKSPACE, FROM, work);

        await step.write();
        step.written();
        await asked;
        // Nor once it is no longer there: what moved away was another thing.
        await onceOnDisk(WORKSPACE, FROM, work);

        expect(work.mock.calls).toEqual([[FROM], [FROM]]);
    });

    it('is left alone in another workspace', async () => {
        await move(FROM, 'envios');

        const readItem = reads();

        await readItemFile({ path: FROM, workspaceId: 'other' });

        expect(readItem).toHaveBeenCalledExactlyOnceWith({ path: FROM, workspaceId: 'other' });
    });
});
