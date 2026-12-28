import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { commitAll, initRepo } from '@mandor/git';
import type { Workspace } from '@mandor/schema';
import { inTurn, writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { listedWorkspaces, madeWorkspace } from '../../src/workspace/listed-workspace.js';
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
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

async function put(...segments: string[]): Promise<void> {
    const file = join(root, 'workspaces', 'w1', ...segments);

    await mkdir(join(file, '..'), { recursive: true });
    await writeFile(file, 'name: x\n', 'utf8');
}

async function listedOne() {
    const [listed] = await listedWorkspaces(root, [WORKSPACE]);

    return listed;
}

describe('a workspace as the list shows it', () => {
    it('tells what it holds and when it was last committed', async () => {
        await put('environments', 'e1.yaml');
        await put('docs', 'guide.md');
        await commitAll(root, 'work');

        const listed = await listedOne();

        expect(listed).toMatchObject({
            ...WORKSPACE,
            contents: { collections: 0, connections: 0, docs: 1, environments: 1, models: 0 },
        });
        expect(Date.parse(listed?.modifiedAt ?? '')).not.toBeNaN();
    });

    it('has no date before anything of it is committed', async () => {
        await expect(listedOne()).resolves.toMatchObject({ modifiedAt: null });
    });

    it('tells of one just made without waiting for what is being committed', async () => {
        const commit = Promise.withResolvers<undefined>();
        const held = inTurn(root, () => commit.promise);

        await put('docs', 'guide.md');

        const made = await madeWorkspace(root, WORKSPACE);

        commit.resolve(undefined);
        await held;
        expect(made).toMatchObject({ ...WORKSPACE, contents: { docs: 1 } });
        expect(Date.parse(made.modifiedAt ?? '')).not.toBeNaN();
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
