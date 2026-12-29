import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { moveTreeNode } from '../../src/tree/move-tree-node.js';
import { readFolderTree } from '../../src/tree/read-tree.js';
import { treeFileNames } from '../../src/tree/tree-entries.js';
import { createTreeFolder, deleteTreeFolder } from '../../src/tree/tree-folder.js';
import { readTreeLevel } from '../../src/tree/tree-level.js';
import { orderTreeLevel } from '../../src/tree/tree-order.js';
import { treeDir, treeFile, treePlaces } from '../../src/tree/tree-path.js';
import type { TreeKind, TreeLeaf, TreeSpace } from '../../src/tree/tree-space.js';

const NOTES: TreeKind = {
    dir: 'notes',
    orderFile: 'notes.yaml',
    isFile: (name) => name.endsWith('.note'),
    assertFile: (name) => {
        if (!name.endsWith('.note') || name.includes('/')) {
            throw new Error(`not a note: ${name}`);
        }
    },
    claimed: ({ name }) => name.toLowerCase(),
    leaf: (_file, path, fileName): TreeLeaf => ({
        kind: 'note',
        path,
        name: fileName,
        title: fileName,
    }),
};

let space: TreeSpace;

beforeEach(async () => {
    const root = await mkdtemp(join(tmpdir(), 'tree-'));

    space = { kind: NOTES, root, workspaceId: 'w1' };
    await mkdir(treeDir(space), { recursive: true });
});

afterEach(async () => {
    await rm(space.root, { force: true, recursive: true, maxRetries: 10 });
});

async function note(path: string): Promise<void> {
    await writeFile(join(treeDir(space), path), '');
}

describe('a tree of files a workspace keeps', () => {
    it('files what it is told, in folders, each level in its saved order', async () => {
        await note('b.note');
        await note('a.note');
        await note('readme.txt');
        await createTreeFolder(space, '', { id: 'sales', name: 'Sales' });
        await moveTreeNode(space, { from: 'a.note', parent: 'sales' });
        await orderTreeLevel(space, '', ['sales', 'b.note']);

        expect(await readFolderTree(space)).toEqual([
            {
                kind: 'folder',
                path: 'sales',
                title: 'Sales',
                children: [{ kind: 'note', path: 'sales/a.note', name: 'a.note', title: 'a.note' }],
            },
            { kind: 'note', path: 'b.note', name: 'b.note', title: 'b.note' },
        ]);
        expect((await readTreeLevel(space, '')).order).toEqual(['sales', 'b.note']);
        expect(await readFile(join(treeDir(space), 'notes.yaml'), 'utf8')).toContain('sales');
        expect((await treeFileNames(treeDir(space), NOTES.isFile)).sort()).toEqual([
            'a.note',
            'b.note',
        ]);
    });

    it('finds a file in whichever folder holds it, and marks the copy of a claimed name', async () => {
        await createTreeFolder(space, '', { id: 'sales', name: 'Sales' });
        await note('a.note');
        await note('sales/A.note');

        expect(treeFile(space, 'A.note')).toBe(join(treeDir(space), 'sales', 'A.note'));
        expect(await readFolderTree(space)).toContainEqual({
            kind: 'folder',
            path: 'sales',
            title: 'Sales',
            children: [
                {
                    kind: 'note',
                    path: 'sales/A.note',
                    name: 'A.note',
                    title: 'A.note',
                    duplicate: true,
                },
            ],
        });
    });

    it('removes a folder with what it holds and says which places it touched', async () => {
        await createTreeFolder(space, '', { id: 'sales', name: 'Sales' });
        await note('sales/a.note');
        await deleteTreeFolder(space, 'sales');

        expect(await readFolderTree(space)).toEqual([]);
        expect(treePlaces(space, 'sales', 'notes.yaml')).toEqual([
            'workspaces/w1/notes/sales',
            'workspaces/w1/notes/notes.yaml',
        ]);
    });
});
