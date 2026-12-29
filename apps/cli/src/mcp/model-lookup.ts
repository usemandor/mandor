import { childPath, modelFileName } from '@mandor/schema';
import { contentHashOf, folderOfComponent } from '@mandor/store-fs';

import { modelNames } from '../named-model/model-names.js';
import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { lineIdOf } from './line-id.js';
import { MODEL_LINES } from './tree-lines.js';

/** Refuses a name no model of the workspace goes by, saying where the names are. */
export async function assertModelThere(
    { repo, workspace }: FoundWorkspace,
    name: string,
): Promise<void> {
    const names = await modelNames(repo.root, workspace.id);

    if (!names.includes(name)) {
        throw new Error(
            `There is no model named "${name}" in this workspace. list_models gives the names there are.`,
        );
    }
}

/**
 * What a write of a model answers: its id, its name and the hash of what it holds now. A write
 * that knows its folder says it, so the tree is not walked for it.
 */
export async function modelAnswer(
    root: string,
    workspaceId: string,
    name: string,
    folder = folderOfComponent(root, workspaceId, { kind: 'model', name }),
) {
    const path = childPath(folder, modelFileName(name));
    const text = await MODEL_LINES.text(root, workspaceId, path);

    return { id: lineIdOf(MODEL_LINES, workspaceId, path), name, hash: contentHashOf(text) };
}
