import { failure, ROOT_GROUP_ID, success } from '@mandor/ipc';
import type { CollectionNode, CollectionSetNode } from '@mandor/schema';
import { bridge, selectOpenResources, shellStore } from '@mandor/shell';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { collectionStore } from '../src/collection-store.js';
import { loadCollection } from '../src/lib/load-collection.js';
import { openAlready, openFolders } from './support/open-folders.js';
import { TWO_FOLDERS } from './support/two-folders.js';

const WORKSPACE = 'events';
const BOTH = ['pedidos', 'envios'];

const [ORDERS, SHIPMENTS] = TWO_FOLDERS as [CollectionSetNode, CollectionSetNode];

type Answer = (nodes: CollectionNode[], standing?: string[]) => void;

type HeldMain = {
    /** What each read asked for, in turn: the whole tree, or all but the collections it keeps. */
    asked: ('whole' | string[])[];
    /** Answers the next read, waiting for it to be asked for. */
    answer: (...answer: Parameters<Answer>) => Promise<void>;
};

/** Main, answering each read when the test says. */
function heldMain(): HeldMain {
    const asked: HeldMain['asked'] = [];
    const answers: Answer[] = [];
    let answered = 0;

    vi.spyOn(bridge.collections, 'tree').mockImplementation(() => {
        asked.push('whole');

        return new Promise((resolve) => {
            answers.push((nodes) => {
                resolve(success(nodes));
            });
        });
    });
    vi.spyOn(bridge.collections, 'part').mockImplementation(({ kept }) => {
        asked.push(kept);

        return new Promise((resolve) => {
            answers.push((nodes, standing = []) => {
                resolve(success({ standing, nodes }));
            });
        });
    });

    return {
        asked,
        answer: async (...answer) => {
            const turn = answered;

            answered += 1;
            await vi.waitFor(() => {
                expect(answers.length).toBeGreaterThan(turn);
            });
            answers[turn]?.(...answer);
        },
    };
}

function item(name: string): CollectionNode {
    return { kind: 'item', itemKind: 'message', name, path: name, tags: [] };
}

function onScreen(): string[] {
    return collectionStore.getState().nodes.map((node) => node.name);
}

afterEach(() => {
    vi.restoreAllMocks();
    collectionStore.getState().reset();
    shellStore.getState().reset();
});

describe('loadCollection', () => {
    it('reads the whole tree of a workspace it does not hold', async () => {
        const main = heldMain();
        const done = loadCollection(WORKSPACE, ['pedidos']);

        await main.answer(TWO_FOLDERS);
        await done;

        expect(main.asked).toEqual(['whole']);
        expect(onScreen()).toEqual(['Pedidos', 'Envios']);
        expect(collectionStore.getState().treeOf).toBe(WORKSPACE);
    });

    it('forgets the folders left open that the tree no longer holds', async () => {
        const main = heldMain();

        openAlready(['pedidos', 'gone'], WORKSPACE);

        const done = loadCollection(WORKSPACE, ['pedidos']);

        await main.answer(TWO_FOLDERS);
        await done;

        expect(openFolders(WORKSPACE)).toEqual(['pedidos']);
    });

    it('reads only the collections that changed, and leaves the rest as it was', async () => {
        const main = heldMain();

        collectionStore.getState().setNodes(TWO_FOLDERS, WORKSPACE);

        const done = loadCollection(WORKSPACE, ['pedidos/pedido-creado', 'pedidos', '']);

        await main.answer([{ ...ORDERS, name: 'Orders' }], BOTH);
        await done;

        expect(main.asked).toEqual([['envios']]);
        expect(onScreen()).toEqual(['Orders', 'Envios']);
        expect(collectionStore.getState().nodes[1]).toBe(SHIPMENTS);
    });

    it('takes what is open along with what somebody else moved', async () => {
        const main = heldMain();
        const { openTab, setOrigins } = shellStore.getState();

        setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
        shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: WORKSPACE });
        openTab(ROOT_GROUP_ID, {
            id: 'paid',
            kind: 'item',
            resource: 'mandor://local/events/item/pedidos/pedido-pagado',
        });
        collectionStore.getState().setNodes(TWO_FOLDERS, WORKSPACE);

        const done = loadCollection(WORKSPACE, ['envios', 'pedidos']);
        const moved = { ...item('envios/pedido-pagado'), name: 'Pedido pagado' };

        await main.answer(
            [
                { ...ORDERS, children: [] },
                { ...SHIPMENTS, children: [moved] },
            ],
            BOTH,
        );
        await done;

        expect(selectOpenResources(shellStore.getState())).toEqual([
            'mandor://local/events/item/envios/pedido-pagado',
        ]);
    });

    it('puts a new collection where it stands, and lets go of one that is gone', async () => {
        const main = heldMain();

        collectionStore.getState().setNodes(TWO_FOLDERS, WORKSPACE);

        const done = loadCollection(WORKSPACE, ['nueva', 'pedidos']);

        await main.answer([{ ...ORDERS, name: 'New', path: 'nueva' }], ['nueva', 'envios']);
        await done;

        expect(onScreen()).toEqual(['New', 'Envios']);
    });

    it('brings a collection that stands and it was not told of, and only that one', async () => {
        const main = heldMain();

        collectionStore.getState().setNodes([ORDERS], WORKSPACE);

        const done = loadCollection(WORKSPACE, ['gone']);

        await main.answer([SHIPMENTS], BOTH);
        await done;

        expect(main.asked).toEqual([['pedidos']]);
        expect(onScreen()).toEqual(['Pedidos', 'Envios']);
        expect(collectionStore.getState().nodes[0]).toBe(ORDERS);
    });

    it('leaves what it keeps as it is on screen when main answers', async () => {
        const main = heldMain();

        collectionStore.getState().setNodes(TWO_FOLDERS, WORKSPACE);

        const done = loadCollection(WORKSPACE, ['pedidos']);

        await vi.waitFor(() => {
            expect(main.asked).toHaveLength(1);
        });
        collectionStore.getState().setNodes([{ ...SHIPMENTS, name: 'Dragged' }], WORKSPACE);
        await main.answer([ORDERS], BOTH);
        await done;

        expect(onScreen()).toEqual(['Pedidos', 'Dragged']);
    });

    it('reads once more, after what is being read, all that changed meanwhile', async () => {
        const main = heldMain();

        collectionStore.getState().setNodes(TWO_FOLDERS, WORKSPACE);

        const first = loadCollection(WORKSPACE, ['pedidos']);

        await vi.waitFor(() => {
            expect(main.asked).toEqual([['envios']]);
        });

        const rest = [
            loadCollection(WORKSPACE, ['envios']),
            loadCollection(WORKSPACE, ['pedidos/pedido-creado']),
        ];

        await main.answer([{ ...ORDERS, name: 'Once' }], BOTH);
        await first;
        expect(onScreen()).toEqual(['Once', 'Envios']);
        expect(collectionStore.getState().reading).toBe(true);

        await main.answer([{ ...ORDERS, name: 'Twice' }, SHIPMENTS], BOTH);
        await Promise.all(rest);
        expect(onScreen()).toEqual(['Twice', 'Envios']);
        expect(main.asked).toEqual([['envios'], []]);
        expect(collectionStore.getState().reading).toBe(false);
    });

    it('reads the whole tree next when that is among what was asked meanwhile', async () => {
        const main = heldMain();

        collectionStore.getState().setNodes(TWO_FOLDERS, WORKSPACE);

        const first = loadCollection(WORKSPACE, ['pedidos']);

        await vi.waitFor(() => {
            expect(main.asked).toHaveLength(1);
        });

        const rest = [
            loadCollection(WORKSPACE, ['envios']),
            loadCollection(WORKSPACE),
            loadCollection(WORKSPACE, ['pedidos']),
        ];

        await main.answer([ORDERS], BOTH);
        await main.answer([SHIPMENTS]);
        await Promise.all([first, ...rest]);

        expect(main.asked).toEqual([['envios'], 'whole']);
        expect(onScreen()).toEqual(['Envios']);
    });

    it('keeps on screen the tree of the workspace asked for last, whichever answers last', async () => {
        const main = heldMain();

        collectionStore.getState().setNodes(TWO_FOLDERS, WORKSPACE);

        const left = loadCollection(WORKSPACE, ['pedidos']);

        await vi.waitFor(() => {
            expect(main.asked).toHaveLength(1);
        });

        const waiting = loadCollection(WORKSPACE, ['envios']);
        const late = main.answer;
        const opened = loadCollection('opened');

        await vi.waitFor(() => {
            expect(main.asked).toEqual([['envios'], 'whole']);
        });
        await late([{ ...ORDERS, name: 'Late' }], BOTH);
        await Promise.all([left, waiting]);
        expect(onScreen()).toEqual(['Pedidos', 'Envios']);
        expect(collectionStore.getState().reading).toBe(true);

        await main.answer([item('opened')]);
        await opened;

        expect(onScreen()).toEqual(['opened']);
        expect(main.asked).toEqual([['envios'], 'whole']);
        expect(collectionStore.getState().reading).toBe(false);
    });

    it('says why something could not be read, leaves the tree as it was and reads on', async () => {
        const part = vi
            .spyOn(bridge.collections, 'part')
            .mockResolvedValue(failure('fs-read', 'x'));
        const tree = vi
            .spyOn(bridge.collections, 'tree')
            .mockResolvedValue(failure('fs-permission', 'x'));

        collectionStore.getState().setNodes(TWO_FOLDERS, WORKSPACE);
        await loadCollection(WORKSPACE, ['pedidos']);

        expect(collectionStore.getState().error).toBe('fs-read');
        expect(onScreen()).toEqual(['Pedidos', 'Envios']);

        await loadCollection(WORKSPACE);

        expect(collectionStore.getState().error).toBe('fs-permission');
        expect(onScreen()).toEqual(['Pedidos', 'Envios']);

        part.mockRejectedValueOnce(new Error('main went away'));
        tree.mockResolvedValue(success([ORDERS]));

        const refused = loadCollection(WORKSPACE, ['pedidos']);
        const next = refused.catch(() => undefined).then(() => loadCollection(WORKSPACE));

        await expect(refused).rejects.toThrow('main went away');
        await next;

        expect(onScreen()).toEqual(['Pedidos']);
        expect(collectionStore.getState().reading).toBe(false);
    });

    /** A write of the workspace left behind reads its tree again, last of all. */
    it('leaves the open workspace alone when another is read again after it', async () => {
        vi.spyOn(bridge.collections, 'tree').mockImplementation(({ workspaceId }) =>
            Promise.resolve(success([item(workspaceId)])),
        );
        shellStore.setState({ activeWorkspaceId: 'opened' });

        const opened = loadCollection('opened');
        const left = loadCollection('left');

        await Promise.all([opened, left]);

        expect(collectionStore.getState().nodes.map((node) => node.name)).toEqual(['opened']);
    });
});
