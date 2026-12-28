import { childPath, modelFileName } from '@mandor/schema';
import { contentHashOf, folderOfModel, type ModelNode, readModelTree } from '@mandor/store-fs';

import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { lineIdOf } from './line-id.js';
import { MODEL_LINES } from './tree-lines.js';

/** The names of the models of a tree, in any folder. */
function namesIn(nodes: readonly ModelNode[]): string[] {
    return nodes.flatMap((node) => ('children' in node ? namesIn(node.children) : [node.name]));
}

export async function modelNames(root: string, workspaceId: string): Promise<string[]> {
    return namesIn(await readModelTree(root, workspaceId));
}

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

/** What a write of a model answers: its id, its name and the hash of what it holds now. */
export async function modelAnswer(root: string, workspaceId: string, name: string) {
    const path = childPath(folderOfModel(root, workspaceId, name), modelFileName(name));
    const text = await MODEL_LINES.text(root, workspaceId, path);

    return { id: lineIdOf(MODEL_LINES, workspaceId, path), name, hash: contentHashOf(text) };
}
