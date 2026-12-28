import { success } from '@mandor/ipc';
import { vi } from 'vitest';
import { createStore } from 'zustand/vanilla';

import { applyFiledChange } from '../../src/filed-tree/filed-changes.js';
import { filedActions, type FiledActions } from '../../src/filed-tree/filed-actions.js';
import { initialFiledSlice, type FiledSlice } from '../../src/filed-tree/filed-slice.js';
import { createFiledTree } from '../../src/filed-tree/filed-tree.js';
import type { FiledTree } from '../../src/filed-tree/filed-tree-shape.js';

/** A page or a folder of pages, the smallest thing a filed tree can file. */
export type Page =
    | { kind: 'page'; path: string; title: string }
    | { kind: 'folder'; path: string; title: string; children: Page[] };

export function page(path: string, title: string): Page {
    return { kind: 'page', path, title };
}

export function folder(path: string, title: string, children: Page[] = []): Page {
    return { kind: 'folder', path, title, children };
}

/** A tree of pages over its own store, with a disk that takes everything until told not to. */
export function fakeFiledTree(nodes: Page[] = []) {
    const store = createStore<FiledSlice<Page> & FiledActions<Page>>()((set) => ({
        ...initialFiledSlice<Page>(),
        ...filedActions<Page>(set, (onDisk, pending) => ({
            nodes: pending.reduce(
                (nodes, { change }) =>
                    applyFiledChange<Page>(nodes, change, (node, title) => ({ ...node, title })),
                onDisk,
            ),
        })),
    }));
    const disk = {
        createFolder: vi.fn(() => Promise.resolve(success(undefined))),
        deleteFolder: vi.fn(() => Promise.resolve(success(undefined))),
        move: vi.fn(() => Promise.resolve(success(undefined))),
        renameFolder: vi.fn(() => Promise.resolve(success(undefined))),
    };
    const read = vi.fn(() => Promise.resolve(undefined));
    const tree: FiledTree<Page> = createFiledTree<Page>({
        area: 'docs',
        store,
        pinKey: (node) => (node.title === '' ? null : node.path),
        read,
        disk: () => disk,
        folder: (path, title) => folder(path, title),
    });

    store.getState().setTree(nodes);

    return { disk, read, store, tree };
}
