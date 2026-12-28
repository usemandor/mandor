import { failure, success, type Empty, type Result } from '@mandor/ipc';
import { byDocTitle, type DocNode } from '@mandor/schema';
import { bridge, selectTabs, shellStore } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { docsStore } from '../src/docs-store.js';
import { createDoc } from '../src/lib/create-doc.js';
import { renameDocLine } from '../src/lib/rename-doc.js';

import { docNode } from './support/doc-tree.js';

const README = { name: 'readme.md', title: 'readme' };

/** The line of the tree at that path, which a rename is asked of. */
function lineAt(path: string): DocNode {
    return docsStore.getState().nodes.find((node) => node.path === path) ?? docNode(path, '');
}

function openResources(): string[] {
    return selectTabs(shellStore.getState()).map((tab) => tab.resource);
}

function resourceOf(name: string): string {
    return `mandor://local-apis/events/doc/${name}`;
}

function titles(): string[] {
    return docsStore.getState().docs.map((doc) => doc.title);
}

/** A disk that answers each making only when the test says so, and lists what it took. */
function heldDisk() {
    const files = [README];
    const answers: ((taken: boolean) => void)[] = [];
    const create = vi.spyOn(bridge.doc, 'create').mockImplementation(({ name = '', title }) => {
        const { promise, resolve } = Promise.withResolvers<boolean>();

        answers.push(resolve);

        return promise.then((taken) => {
            if (!taken) {
                return failure('fs-write', 'no');
            }

            files.push({ name, title });

            return success(name);
        });
    });
    const list = vi
        .spyOn(bridge.doc, 'list')
        .mockImplementation(() =>
            Promise.resolve(
                success(files.toSorted(byDocTitle).map(({ name, title }) => docNode(name, title))),
            ),
        );

    return {
        create,
        list,
        drawn: () => create.mock.calls.map(([request]) => request.name ?? ''),
        answer: async (at: number, taken = true) => {
            await vi.waitFor(() => {
                expect(answers.length).toBeGreaterThan(at);
            });
            answers[at]?.(taken);
        },
    };
}

beforeEach(() => {
    vi.restoreAllMocks();
    docsStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local APIs', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
    docsStore.getState().setTree([docNode(README.name, README.title)]);
});

afterEach(() => {
    shellStore.getState().reset();
});

/** Reaches `doc-list`, the list a doc is painted on. */
describe('making one doc', () => {
    it('is on the list, open and being named before main answers', async () => {
        const disk = heldDisk();
        const made = createDoc('events', 'notas');
        const born = docsStore.getState().docs.find((doc) => doc.title === 'notas')?.name ?? '';

        expect(titles()).toEqual(['notas', 'readme']);
        expect(openResources()).toEqual([resourceOf(born)]);
        expect(docsStore.getState().renaming).toBe(born);
        expect(docsStore.getState().texts[resourceOf(born)]).toBe('');

        await disk.answer(0);
        await made;

        expect(disk.create).toHaveBeenCalledWith({
            workspaceId: 'events',
            name: born,
            title: 'notas',
            folder: '',
        });
        expect(titles()).toEqual(['notas', 'readme']);
        expect(docsStore.getState().pending).toEqual([]);
    });

    it('takes five clicks at once, each numbered past the one before', async () => {
        const disk = heldDisk();
        const made = [1, 2, 3, 4, 5].map(() => createDoc('events', 'readme'));

        expect(titles()).toEqual([
            'readme',
            'readme 2',
            'readme 3',
            'readme 4',
            'readme 5',
            'readme 6',
        ]);

        for (const at of [0, 1, 2, 3, 4]) {
            await disk.answer(at);
        }

        await Promise.all(made);

        expect(titles()).toHaveLength(6);
        expect(new Set(disk.drawn()).size).toBe(5);
    });

    it('takes the row and its tab back when disk refuses, and keeps the name typed', async () => {
        const disk = heldDisk();
        const made = createDoc('events', 'notas');
        const born = docsStore.getState().renaming ?? '';
        const rename = Promise.withResolvers<Result<Empty>>();

        // Main answers in the order it was asked: the rename of a file never made fails after.
        vi.spyOn(bridge.doc, 'rename').mockReturnValue(rename.promise);

        const named = renameDocLine('events', lineAt(born), 'Pedidos del mes');

        await disk.answer(0, false);
        await made;
        rename.resolve(failure('fs-read', 'missing'));
        await named;

        expect(titles()).toEqual(['readme']);
        expect(openResources()).toEqual([]);
        expect(docsStore.getState().renaming).toBeNull();
        expect(docsStore.getState().error).toBe('fs-write');
        expect(docsStore.getState().errorDetail).toBe('Pedidos del mes');
    });

    it('leaves the tab of a refused doc somebody already wrote in', async () => {
        const disk = heldDisk();
        const made = createDoc('events', 'notas');
        const born = docsStore.getState().renaming ?? '';

        docsStore.getState().setText(resourceOf(born), '# Escrito');
        await disk.answer(0, false);
        await made;

        expect(openResources()).toEqual([resourceOf(born)]);
        expect(docsStore.getState().texts[resourceOf(born)]).toBe('# Escrito');
    });

    it('paints nothing in the workspace the window moved to, and leaves no rename on', async () => {
        const disk = heldDisk();
        const made = createDoc('events', 'notas');

        shellStore.setState({ activeWorkspaceId: 'other' });
        docsStore.getState().forgetTree();

        expect(titles()).toEqual([]);
        expect(docsStore.getState().renaming).toBeNull();

        await disk.answer(0);
        await made;

        expect(titles()).toEqual([]);
    });
});
