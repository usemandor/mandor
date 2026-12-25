import { cp } from 'node:fs/promises';

import type { WorkspaceKind } from '@mandor/schema';
import {
    createWorkspace,
    fileExists,
    loadRepo,
    repoFile,
    repoRelative,
    workspaceFile,
    WorkspaceGoneError,
    type ImportStage,
} from '@mandor/store-fs';

import { freeWorkspaceName } from './free-workspace-name.js';

/** The workspace a document lands in. */
export type LandingTarget = {
    workspaceId: string;
    /** A workspace the import makes: it is there from the first document that lands in it. */
    creating?: { name: string; made: boolean } | undefined;
};

/**
 * Puts the workspace the import makes into the stage of a document, when no earlier one has, and
 * answers the places that land with it. One made and gone again was deleted, and is not brought
 * back. Run in the turn of the repo, so the list of workspaces is the one that stands.
 */
export async function stageWorkspace(
    root: string,
    stage: ImportStage,
    { workspaceId, creating }: LandingTarget,
    kind: WorkspaceKind,
): Promise<string[]> {
    if (creating === undefined || (await fileExists(workspaceFile(root, workspaceId)))) {
        return [];
    }

    if (creating.made) {
        throw new WorkspaceGoneError(workspaceId);
    }

    const { workspaces } = await loadRepo(root);
    const name = freeWorkspaceName(
        workspaces.map((workspace) => workspace.name),
        creating.name,
    );

    await cp(repoFile(root), repoFile(stage.new));
    await createWorkspace(stage.new, { id: workspaceId, name, kind });

    return [
        repoRelative(root, repoFile(root)),
        repoRelative(root, workspaceFile(root, workspaceId)),
    ];
}
