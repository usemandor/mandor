import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import {
    createWorkspace,
    openStage,
    repoFile,
    workspaceFile,
    WorkspaceGoneError,
    writeRepoTree,
} from '@mandor/store-fs';
import { describe, expect, it } from 'vitest';

import { stageWorkspace } from '../../src/import/new-workspace.js';
import { copiedRepo } from '../support/copied-repo.js';

const repo = copiedRepo(async (root) => {
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'shop', name: 'Shop', kind: 'sync' });
});

describe('the workspace an import makes', () => {
    it('is put into the stage with a free name, and the repo is left as it was', async () => {
        const root = await repo();
        const stage = await openStage(root);
        const before = await readFile(repoFile(root), 'utf8');
        const target = { workspaceId: 'new', creating: { name: 'Shop', made: false } };

        const places = await stageWorkspace(root, stage, target, 'sync');

        expect(places).toEqual(['mandor.yaml', 'workspaces/new/workspace.yaml']);
        await expect(readFile(workspaceFile(stage.new, 'new'), 'utf8')).resolves.toContain(
            'name: Shop (2)',
        );
        await expect(readFile(join(stage.new, 'mandor.yaml'), 'utf8')).resolves.toContain('new');
        await expect(readFile(repoFile(root), 'utf8')).resolves.toBe(before);
    });

    it('is not put for one that is there, nor brought back once deleted', async () => {
        const root = await repo();
        const stage = await openStage(root);

        await expect(stageWorkspace(root, stage, { workspaceId: 'shop' }, 'sync')).resolves.toEqual(
            [],
        );
        await expect(
            stageWorkspace(
                root,
                stage,
                { workspaceId: 'gone', creating: { name: 'Gone', made: true } },
                'sync',
            ),
        ).rejects.toThrow(WorkspaceGoneError);
    });
});
