import { failure, success } from '@mandor/ipc';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { applyFiledChange } from '../../src/filed-tree/filed-changes.js';
import { deleteFiled } from '../../src/filed-tree/filed-delete.js';
import { makeFiledFolder } from '../../src/filed-tree/filed-folder.js';
import { filedFolderPaths } from '../../src/filed-tree/filed-folder-paths.js';
import { filedLines } from '../../src/filed-tree/filed-lines.js';
import { filedWriter } from '../../src/filed-tree/filed-list.js';
import { landFiledTree } from '../../src/filed-tree/land-filed-tree.js';
import type { FiledNode } from '../../src/filed-tree/filed-node.js';
import { placeFiled } from '../../src/filed-tree/filed-place.js';
import { pinsStore } from '../../src/pins/pins-store.js';
import { shellStore } from '../../src/shell-store.js';
import { fakeFiledTree, folder, page, type Page } from '../support/fake-filed-tree.js';

const INTRO = page('intro', 'Intro');
const SETUP = page('guides/setup', 'Setup');
const GUIDES = folder('guides', 'Guides', [SETUP]);
const TREE = [INTRO, GUIDES];

function named(node: Page, title: string): Page {
    return { ...node, title };
}

function opened(): string[] {
    return [...(shellStore.getState().openFolders['events']?.['docs'] ?? [])].sort();
}

function titles(nodes: readonly Page[]): string[] {
    return nodes.map((node) => node.title);
}

beforeEach(() => {
    shellStore.getState().reset();
    pinsStore.setState(pinsStore.getInitialState(), true);
    shellStore.setState({ activeWorkspaceId: 'events' });
});

describe('the lines of a filed tree', () => {
    it('lists what an open folder holds and hides what a closed one does', () => {
        const shown = filedLines(TREE, ['guides']);

        expect(shown.map((line) => [line.id, line.level, line.expanded])).toEqual([
            ['intro', 1, undefined],
            ['guides', 1, true],
            ['guides/setup', 2, undefined],
        ]);
        expect(filedLines(TREE, []).map((line) => line.expanded)).toEqual([undefined, false]);
    });
});

describe('a change drawn on a filed tree', () => {
    const BY_TITLE: Page[] = [page('a', 'Alpha'), folder('f', 'Folder', [page('f/b', 'Beta')])];

    it('keeps a level read by title in title order, inside folders too', () => {
        const added = applyFiledChange<Page>(
            BY_TITLE,
            { kind: 'add', parent: 'f', node: page('f/z', 'Aardvark') },
            named,
        );
        const inner = added[1] as Page & { children: Page[] };

        expect(titles(inner.children)).toEqual(['Aardvark', 'Beta']);

        const renamed = applyFiledChange<Page>(
            BY_TITLE,
            { kind: 'rename', path: 'a', name: 'Zulu' },
            named,
        );

        expect(titles(renamed)).toEqual(['Folder', 'Zulu']);
    });

    it('leaves a level somebody ordered as it was', () => {
        const ordered = [page('b', 'Beta'), page('a', 'Alpha')];
        const added = applyFiledChange<Page>(
            ordered,
            { kind: 'add', parent: '', node: page('c', 'Aaa') },
            named,
        );

        expect(titles(added).slice(0, 2)).toEqual(['Beta', 'Alpha']);
        expect(
            titles(applyFiledChange<Page>(ordered, { kind: 'remove', path: 'b' }, named)),
        ).toEqual(['Alpha']);
    });
});

describe('the actions of a filed tree', () => {
    it('folds, takes, names and forgets', () => {
        const { store } = fakeFiledTree(TREE);
        const actions = store.getState();

        actions.setSelected(['intro']);
        actions.setDeleting(['intro']);
        actions.nameJustMade('intro');

        expect(store.getState()).toMatchObject({
            selected: ['intro'],
            deleting: ['intro'],
            renaming: 'intro',
            justMade: true,
            listed: true,
        });

        actions.setRenaming(null);
        actions.setError('fs-read', 'Intro');

        expect(store.getState()).toMatchObject({
            justMade: false,
            error: 'fs-read',
            errorDetail: 'Intro',
        });

        actions.forgetTree();

        expect(store.getState()).toMatchObject({ nodes: [], selected: [], listed: false });
    });

    it('opens the folders that hide a line it shows', () => {
        const { store, tree } = fakeFiledTree(TREE);

        tree.showLine('events', 'guides/setup');

        expect(opened()).toEqual(['guides']);
        expect(store.getState().selected).toEqual(['guides/setup']);
    });

    it('opens and closes a folder, and closes all of them at once', () => {
        const { tree } = fakeFiledTree(TREE);

        tree.fold('events', 'guides', false);
        tree.fold('events', 'guides/deep', false);
        tree.fold('events', 'guides', true);

        expect(opened()).toEqual(['guides/deep']);

        tree.foldAll('events');

        expect(opened()).toEqual([]);
    });
});

describe('a filed tree as disk answers it', () => {
    const NESTED = [folder('guides', 'Guides', [folder('guides/deep', 'Deep'), SETUP]), INTRO];

    it('names every folder it holds, at every depth', () => {
        expect(filedFolderPaths(NESTED)).toEqual(['guides', 'guides/deep']);
    });

    it('forgets the folders left open that are gone, and none while a change is on its way', () => {
        const { store, tree } = fakeFiledTree(TREE);
        const filed = { area: tree.area, store };

        tree.fold('events', 'guides', false);
        tree.fold('events', 'gone', false);
        store
            .getState()
            .setPending([{ workspaceId: 'events', change: { kind: 'remove', path: 'intro' } }]);
        landFiledTree(filed, 'events', NESTED);

        expect(opened()).toEqual(['gone', 'guides']);

        store.getState().setPending([]);
        landFiledTree(filed, 'events', NESTED);

        expect(opened()).toEqual(['guides']);
        expect(store.getState().nodes).toBe(NESTED);
    });
});

describe('the writes of a filed tree', () => {
    it('keeps the name a refusal was about and reads the tree again', async () => {
        const { read, store } = fakeFiledTree(TREE);
        const write = filedWriter(store, read);

        await write('events', [
            {
                change: { kind: 'rename', path: 'intro', name: 'Start' },
                write: () => Promise.resolve(failure('bad-request', 'no')),
            },
        ]);

        expect(store.getState()).toMatchObject({
            error: 'bad-request',
            errorDetail: 'Start',
            pending: [],
        });
        expect(read).toHaveBeenCalledWith('events');
    });
});

describe('a new folder of a filed tree', () => {
    it('is on screen at once, numbered past its siblings, and waiting for its name', async () => {
        const { disk, store, tree } = fakeFiledTree(TREE);
        const made = makeFiledFolder(tree, 'events', 'Guides');

        const born = store.getState().nodes.find((node) => node.title === 'Guides 2');

        expect(born).toBeDefined();
        expect(opened()).toEqual([born?.path]);
        expect(store.getState().renaming).toBe(born?.path);

        await made;

        expect(disk.createFolder).toHaveBeenCalledWith(
            expect.objectContaining({ workspaceId: 'events', parent: '', name: 'Guides 2' }),
        );
    });

    it('stops naming one disk refused', async () => {
        const { disk, store, tree } = fakeFiledTree(TREE);

        disk.createFolder.mockResolvedValueOnce(failure('fs-full', 'no') as never);
        await makeFiledFolder(tree, 'events', 'Other', 'guides');

        expect(store.getState().renaming).toBeNull();
    });
});

describe('moving in a filed tree', () => {
    it('takes what was selected and folded along, and puts it back on a refusal', async () => {
        const inner = folder('guides/deep', 'Deep');
        const onDisk = [folder('guides', 'Guides', [inner]), folder('other', 'Other')];
        const { disk, read, store, tree } = fakeFiledTree(onDisk);
        const spot = { parent: 'other', before: null };

        store.getState().setSelected(['guides/deep']);
        tree.fold('events', 'guides/deep', false);
        await placeFiled(tree, 'events', [inner], spot);

        expect(disk.move).toHaveBeenCalledWith({
            workspaceId: 'events',
            from: 'guides/deep',
            parent: 'other',
            before: null,
        });
        expect(store.getState().selected).toEqual(['other/deep']);
        expect(opened()).toEqual(['other', 'other/deep']);

        tree.foldAll('events');
        tree.fold('events', 'guides/deep', false);

        store.getState().setSelected(['guides/deep']);
        disk.move.mockResolvedValueOnce(failure('fs-full', 'no') as never);
        // Disk still holds the folder where it was, and never saw it where it was headed.
        read.mockImplementationOnce(() => {
            landFiledTree({ area: tree.area, store }, 'events', onDisk);

            return Promise.resolve(undefined);
        });
        await placeFiled(tree, 'events', [inner], spot);

        expect(store.getState().selected).toEqual(['guides/deep']);
        expect(opened()).toContain('guides/deep');
    });

    it('moves on the drawn tree, pins on top', async () => {
        const { disk, tree } = fakeFiledTree(TREE);

        expect(titles(tree.drawn())).toEqual(['Intro', 'Guides']);
        tree.placeDrawn('events', [INTRO], { parent: 'guides', before: null });

        await vi.waitFor(() => {
            expect(disk.move).toHaveBeenCalled();
        });
    });
});

describe('deleting in a filed tree', () => {
    function leaves() {
        const held = { written: vi.fn(), takeBack: vi.fn() };
        const remove = vi.fn(() => Promise.resolve(success(undefined)));

        return {
            held,
            remove,
            leaves: {
                isLeaf: (node: FiledNode<Page>) => node.kind === 'page',
                remove,
                hold: () => held,
            },
        };
    }

    it('removes leaves through the feature and folders through the tree', async () => {
        const { disk, tree } = fakeFiledTree(TREE);
        const fake = leaves();

        await expect(deleteFiled(tree, fake.leaves, 'events', [INTRO, GUIDES])).resolves.toBe(true);

        expect(fake.remove).toHaveBeenCalledWith('events', INTRO);
        expect(disk.deleteFolder).toHaveBeenCalledWith({ workspaceId: 'events', folder: 'guides' });
        expect(fake.held.written).toHaveBeenCalledTimes(2);
        expect(fake.held.takeBack).not.toHaveBeenCalled();
    });

    it('gives back what was held when disk refuses', async () => {
        const { tree } = fakeFiledTree(TREE);
        const fake = leaves();

        fake.remove.mockResolvedValueOnce(failure('fs-full', 'no') as never);

        await expect(deleteFiled(tree, fake.leaves, 'events', [INTRO])).resolves.toBe(false);
        expect(fake.held.takeBack).toHaveBeenCalled();
    });
});
