import { cp } from 'node:fs/promises';

import type { CreateWorkspaceInput } from '@mandor/schema';

import { repoFile } from '../repo/repo-path.js';
import { repoRelative } from '../repo/repo-relative.js';
import { createWorkspace } from '../workspace/create-workspace.js';
import { workspaceFile } from '../workspace/workspace-path.js';
import type { ImportStage } from './import-stage.js';

/**
 * Makes a workspace in the stage of a document, so that it lands with what goes into it or not at
 * all, and answers the places that land with it. In the turn of the repo: the list of workspaces
 * it adds itself to is the one that stands.
 */
export async function stageNewWorkspace(
    root: string,
    stage: ImportStage,
    input: CreateWorkspaceInput,
): Promise<string[]> {
    await cp(repoFile(root), repoFile(stage.new));
    await createWorkspace(stage.new, input);

    return [repoRelative(root, repoFile(root)), repoRelative(root, workspaceFile(root, input.id))];
}
