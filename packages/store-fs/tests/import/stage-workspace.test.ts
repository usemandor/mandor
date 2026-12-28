import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { openStage } from '../../src/import/import-stage.js';
import { landStage } from '../../src/import/land-stage.js';
import { stageNewWorkspace } from '../../src/import/stage-workspace.js';
import { loadRepo } from '../../src/repo/load-repo.js';
import { writeRepoTree } from '../../src/repo/write-repo-tree.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-stage-ws-'));
    await writeRepoTree(root, 'Demo');
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('a workspace made in the stage of a document', () => {
    it('is not there until the stage lands, and then it is', async () => {
        const stage = await openStage(root);
        const places = await stageNewWorkspace(root, stage, {
            id: 'shop',
            name: 'Shop',
            kind: 'sync',
        });

        expect((await loadRepo(root)).workspaces).toEqual([]);

        await landStage(root, stage, places);

        expect((await loadRepo(root)).workspaces).toMatchObject([{ id: 'shop', name: 'Shop' }]);
    });
});
