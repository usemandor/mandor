import { shellStore } from '@mandor/shell';

import { docTree } from './doc-tree.js';

/** Closes every folder of the docs of the open workspace. */
export function foldWorkspaceDocs(): void {
    const workspaceId = shellStore.getState().activeWorkspaceId;

    if (workspaceId === null) {
        return;
    }

    docTree.foldAll(workspaceId);
}
