import { shellStore } from '@mandor/shell';

import { modelTree } from './model-tree.js';

/** Closes every folder of the models of the open workspace. */
export function foldWorkspaceModels(): void {
    const workspaceId = shellStore.getState().activeWorkspaceId;

    if (workspaceId === null) {
        return;
    }

    modelTree.foldAll(workspaceId);
}
