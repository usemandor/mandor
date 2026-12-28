import { failure, success, type Result } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { collectionStore } from '../../src/collection-store.js';
import { cancelNaming } from '../../src/lib/cancel-naming.js';
import { createCollectionNode } from '../../src/lib/create-collection-node.js';
import { nodeAt } from '../../src/lib/node-at.js';
import { placeCollectionNodes } from '../../src/lib/place-collection-nodes.js';
import { removeCollectionNodes } from '../../src/lib/remove-collection-nodes.js';
import { renameCollectionNode } from '../../src/lib/rename-collection-node.js';
import { siblingNames } from '../../src/lib/sibling-names.js';
import { writeTreeAhead } from '../../src/lib/write-ahead.js';
import { treeOnDisk } from '../support/tree-on-disk.js';
import { TWO_FOLDERS } from '../support/two-folders.js';

const WORKSPACE = 'events';
const FOLDER = { itemKind: null, name: 'Nueva', parent: '' };

type Answer<T> = (answer: Result<T>) => void;

/** A main that answers only when the test says so: what is on screen meanwhile is the window's. */
function heldMain() {
    const created: Answer<string>[] = [];
    const renamed: Answer<Record<string, never>>[] = [];
    const removed: Answer<Record<string, never>>[] = [];
    const moved: Answer<Record<string, never>>[] = [];

    function held<T>(answers: Answer<T>[]): Promise<Result<T>> {
        const { promise, resolve } = Promise.withResolvers<Result<T>>();

        answers.push(resolve);

        return promise;
    }

    return {
        created,
        renamed,
        removed,
        moved,
        create: vi.spyOn(bridge.collections, 'create').mockImplementation(() => held(created)),
        rename: vi
            .spyOn(bridge.collections, 'renameFolder')
            .mockImplementation(() => held(renamed)),
        remove: vi.spyOn(bridge.collections, 'delete').mockImplementation(() => held(removed)),
        move: vi.spyOn(bridge.collections, 'move').mockImplementation(() => held(moved)),
    };
}

function names(parent = ''): string[] {
    return siblingNames(collectionStore.getState().nodes, parent);
}

function madeId(main: ReturnType<typeof heldMain>, at = 0): string {
    return main.create.mock.calls[at]?.[0].id ?? '';
}

/** Lets every answer given so far be acted on. */
function settled(): Promise<void> {
    return vi.waitFor(() => {
        expect(collectionStore.getState().pending).toEqual([]);
    });
}

beforeEach(() => {
    vi.restoreAllMocks();
    collectionStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local APIs', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: WORKSPACE });
    collectionStore.getState().setNodes(TWO_FOLDERS, WORKSPACE);
    treeOnDisk(TWO_FOLDERS);
});

afterEach(() => {
    collectionStore.getState().reset();
    shellStore.getState().reset();
});

describe('a change of the tree painted before main answers (writeTreeAhead)', () => {
    it('paints five clicks at once, each under a name and an id of its own', async () => {
        const main = heldMain();
        const clicks = Array.from({ length: 5 }, () => createCollectionNode(WORKSPACE, FOLDER));

        expect(names().slice(2)).toEqual(['Nueva', 'Nueva 2', 'Nueva 3', 'Nueva 4', 'Nueva 5']);

        await vi.waitFor(() => {
            expect(main.create).toHaveBeenCalledTimes(5);
        });
        expect(new Set(main.create.mock.calls.map(([request]) => request.id)).size).toBe(5);
        expect(collectionStore.getState().renaming).toBe(madeId(main, 4));

        for (const [index, answer] of main.created.entries()) {
            answer(success(madeId(main, index)));
        }

        await Promise.all(clicks);
    });

    it('takes a node that could not be saved off the screen, and says why', async () => {
        const main = heldMain();
        const made = createCollectionNode(WORKSPACE, FOLDER);

        await vi.waitFor(() => {
            expect(main.created).toHaveLength(1);
        });
        main.created[0]?.(failure('fs-write', 'denied'));
        await made;

        expect(names()).toEqual(['Pedidos', 'Envios']);
        expect(collectionStore.getState().error).toBe('fs-write');
        expect(collectionStore.getState().renaming).toBeNull();
    });

    it('takes what hung from a node that could not be saved off with it', async () => {
        const main = heldMain();
        const made = createCollectionNode(WORKSPACE, FOLDER);
        const path = collectionStore.getState().renaming ?? '';
        const inside = createCollectionNode(WORKSPACE, { ...FOLDER, parent: path });

        expect(names(path)).toEqual(['Nueva']);

        await vi.waitFor(() => {
            expect(main.created).toHaveLength(2);
        });
        main.created[0]?.(failure('fs-write', 'denied'));
        await made;
        collectionStore.getState().setError(null);
        main.created[1]?.(failure('name-taken', 'no parent'));
        await inside;

        expect(names()).toEqual(['Pedidos', 'Envios']);
        expect(collectionStore.getState().error).toBeNull();
    });

    it('keeps the name typed before main answered, and sends it behind the creation', async () => {
        const main = heldMain();
        const made = createCollectionNode(WORKSPACE, FOLDER);
        const path = collectionStore.getState().renaming ?? '';
        const node = nodeAt(collectionStore.getState().nodes, path);
        const renamed = node === null ? null : renameCollectionNode(WORKSPACE, node, 'Cobros');

        expect(names()).toEqual(['Pedidos', 'Envios', 'Cobros']);

        await vi.waitFor(() => {
            expect(main.rename).toHaveBeenCalledWith({
                workspaceId: WORKSPACE,
                path,
                name: 'Cobros',
            });
        });
        expect(main.create.mock.invocationCallOrder[0]).toBeLessThan(
            main.rename.mock.invocationCallOrder[0] ?? 0,
        );

        treeOnDisk([...TWO_FOLDERS, { kind: 'collection', name: 'Nueva', path, children: [] }]);
        main.created[0]?.(success(path));
        await made;

        expect(names()).toEqual(['Pedidos', 'Envios', 'Cobros']);

        main.renamed[0]?.(success({}));
        await renamed;
        await settled();
    });

    it('takes back a folder deleted before main answered that it was made', async () => {
        const main = heldMain();
        const made = createCollectionNode(WORKSPACE, FOLDER);
        const path = collectionStore.getState().renaming ?? '';
        const node = nodeAt(collectionStore.getState().nodes, path);
        const cancelled = node === null ? null : cancelNaming(WORKSPACE, node);

        expect(names()).toEqual(['Pedidos', 'Envios']);

        await vi.waitFor(() => {
            expect(main.remove).toHaveBeenCalledWith({ workspaceId: WORKSPACE, path });
        });
        main.created[0]?.(success(path));
        await made;

        expect(names()).toEqual(['Pedidos', 'Envios']);

        main.removed[0]?.(success({}));
        await cancelled;
        await settled();
    });

    it('draws a node once when the disk hands it back before it was confirmed', async () => {
        const main = heldMain();
        const made = createCollectionNode(WORKSPACE, FOLDER);
        const painted = collectionStore.getState().nodes;

        collectionStore.getState().setNodes(painted, WORKSPACE);

        expect(names()).toEqual(['Pedidos', 'Envios', 'Nueva']);

        await vi.waitFor(() => {
            expect(main.created).toHaveLength(1);
        });
        main.created[0]?.(success(madeId(main)));
        await made;
    });

    it('brings a deleted folder back when the delete is refused', async () => {
        const main = heldMain();
        const gone = removeCollectionNodes(WORKSPACE, TWO_FOLDERS.slice(0, 1));

        expect(names()).toEqual(['Envios']);

        await vi.waitFor(() => {
            expect(main.removed).toHaveLength(1);
        });
        main.removed[0]?.(failure('fs-write', 'denied'));
        await gone;

        expect(names()).toEqual(['Pedidos', 'Envios']);
        expect(collectionStore.getState().error).toBe('fs-write');
    });

    it('moves a node at once, and puts it back when the move is refused', async () => {
        const main = heldMain();
        const item = nodeAt(TWO_FOLDERS, 'envios/envio-creado');

        collectionStore.getState().setSelected(['envios/envio-creado']);

        const moved = placeCollectionNodes(WORKSPACE, item === null ? [] : [item], {
            parent: 'pedidos',
            before: 'pedido-pagado',
        });

        expect(names('pedidos')).toEqual(['Pedido creado', 'Envio creado', 'Pedido pagado']);
        expect(collectionStore.getState().selected).toEqual(['pedidos/envio-creado']);

        await vi.waitFor(() => {
            expect(main.moved).toHaveLength(1);
        });
        main.moved[0]?.(failure('fs-write', 'denied'));
        await moved;

        expect(names('envios')).toEqual(['Envio creado', 'Envio anulado']);
        expect(collectionStore.getState().selected).toEqual(['envios/envio-creado']);
    });

    it('sends a second gesture only once the one before sent all it had to', async () => {
        const main = heldMain();
        const both = removeCollectionNodes(WORKSPACE, TWO_FOLDERS);
        const made = createCollectionNode(WORKSPACE, FOLDER);

        await vi.waitFor(() => {
            expect(main.remove).toHaveBeenCalledTimes(1);
        });
        expect(main.create).not.toHaveBeenCalled();

        main.removed[0]?.(success({}));
        await vi.waitFor(() => {
            expect(main.create).toHaveBeenCalledTimes(1);
        });
        main.removed[1]?.(success({}));
        main.created[0]?.(success(madeId(main)));
        await Promise.all([both, made]);
    });

    it('forgets what it painted once main answered and the disk was read', async () => {
        const write = vi.fn(() => Promise.resolve(success({})));
        const change = { kind: 'rename', path: 'pedidos', name: 'Cobros' } as const;

        await expect(writeTreeAhead(WORKSPACE, [{ change, write }])).resolves.toBe(true);

        expect(collectionStore.getState().pending).toEqual([]);
    });
});
