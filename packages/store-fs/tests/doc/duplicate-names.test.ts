// Two files of one name in two folders: a hand edit or a merge leaves that. The tree shows both
// and says which one is a copy; what is read, written, moved and deleted by name is the other.
import { readDocTree } from '../../src/doc/read-doc-tree.js';
import { deleteDoc, listDocs, readDoc, writeDoc } from '../../src/index.js';
import type { DocNode } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { freshWorkspace, read, repo, titled, WORKSPACE, write } from './docs-fixture.js';

const ZETA = 'aaaaaaaaaaaa';
const ALFA = 'bbbbbbbbbbbb';

freshWorkspace();

/** Folder `bbbb…` reads first, by its title; folder `aaaa…` comes first by its id. */
async function twice(): Promise<void> {
    await write(`${ALFA}/folder.yaml`, 'name: Alfa\n');
    await write(`${ALFA}/x.md`, `${titled('De Alfa')}alfa\n`);
    await write(`${ZETA}/folder.yaml`, 'name: Zeta\n');
    await write(`${ZETA}/x.md`, `${titled('De Zeta')}zeta\n`);
}

/** Every line of a doc: where it is, and whether it is marked as a copy. */
async function docLines(): Promise<[string, boolean][]> {
    function lines(nodes: readonly DocNode[]): [string, boolean][] {
        return nodes.flatMap((node): [string, boolean][] =>
            node.kind === 'folder' ? lines(node.children) : [[node.path, node.duplicate === true]],
        );
    }

    return lines(await readDocTree(repo.root, WORKSPACE));
}

describe('a file name two folders hold', () => {
    it('shows both, and marks the one that is not read by name', async () => {
        await twice();

        expect(await docLines()).toEqual([
            [`${ALFA}/x.md`, true],
            [`${ZETA}/x.md`, false],
        ]);
        expect(await readDoc(repo.root, WORKSPACE, 'x.md')).toContain('zeta');
        expect(await listDocs(repo.root, WORKSPACE)).toEqual([{ name: 'x.md', title: 'De Zeta' }]);
    });

    it('writes the one the tree shows as the doc and leaves the copy as it was', async () => {
        await twice();

        await writeDoc(repo.root, WORKSPACE, 'x.md', 'nuevo\n');

        expect(await read(`${ZETA}/x.md`)).toBe(`${titled('De Zeta')}nuevo\n`);
        expect(await read(`${ALFA}/x.md`)).toBe(`${titled('De Alfa')}alfa\n`);
    });

    it('takes a file at the top first, and a folder before the ones inside it', async () => {
        await write('cccccccccccc/dddddddddddd/x.md', 'deep\n');
        await write('cccccccccccc/x.md', 'folder\n');
        await write('eeeeeeeeeeee/y.md', 'folder\n');
        await write('y.md', 'top\n');

        expect(await docLines()).toEqual(
            expect.arrayContaining([
                ['cccccccccccc/x.md', false],
                ['cccccccccccc/dddddddddddd/x.md', true],
                ['y.md', false],
                ['eeeeeeeeeeee/y.md', true],
            ]),
        );
        expect(await readDoc(repo.root, WORKSPACE, 'x.md')).toBe('folder\n');
        expect(await readDoc(repo.root, WORKSPACE, 'y.md')).toBe('top\n');
    });

    it('deletes the copy when its folder is told, and nothing else', async () => {
        await twice();

        await deleteDoc(repo.root, WORKSPACE, 'x.md', ALFA);

        expect(await docLines()).toEqual([[`${ZETA}/x.md`, false]]);
    });
});
