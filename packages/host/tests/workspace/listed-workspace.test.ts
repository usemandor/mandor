import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { commitAll, initRepo } from '@mandor/git';
import type { Workspace } from '@mandor/schema';
import { writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { listedWorkspace, listedWorkspaces } from '../../src/workspace/listed-workspace.js';
import { copiedRepo } from '../support/copied-repo.js';

let root: string;

const freshRepo = copiedRepo(async (root) => {
    await writeRepoTree(root, 'Demo');
    await initRepo(root);
});

const WORKSPACE: Workspace = { id: 'w1', kind: 'async', name: 'Pagos' };

beforeEach(async () => {
    root = await freshRepo();
});

afterEach(async () => {
    await rm(root, { recursive: true, force: true });
});

async function put(...segments: string[]): Promise<void> {
    const file = join(root, 'workspaces', 'w1', ...segments);

    await mkdir(join(file, '..'), { recursive: true });
    await writeFile(file, 'name: x\n', 'utf8');
}

describe('a workspace as the list shows it', () => {
    it('tells what it holds and when it was last committed', async () => {
        await put('environments', 'e1.yaml');
        await put('docs', 'guide.md');
        await commitAll(root, 'work');

        const listed = await listedWorkspace(root, WORKSPACE);

        expect(listed).toMatchObject({
            ...WORKSPACE,
            contents: { collections: 0, connections: 0, docs: 1, environments: 1 },
        });
        expect(Date.parse(listed.modifiedAt ?? '')).not.toBeNaN();
    });

    it('has no date before anything of it is committed', async () => {
        await expect(listedWorkspace(root, WORKSPACE)).resolves.toMatchObject({
            modifiedAt: null,
        });
    });

    /** A file where a folder should be: the count fails, the list does not. */
    it('keeps in the list one that cannot be counted, with no counts', async () => {
        await put('environments');

        const listed = await listedWorkspaces(root, [WORKSPACE, { ...WORKSPACE, id: 'w2' }]);

        expect(listed.map((each) => [each.id, each.contents === null])).toEqual([
            ['w1', true],
            ['w2', false],
        ]);
    });
});
