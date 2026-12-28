import { shellStore } from '@mandor/shell';

import { docsStore } from '../docs-store.js';
import { docFolderPaths } from './doc-nodes.js';

/** Closes every folder of the docs of the open workspace. */
export function foldWorkspaceDocs(): void {
    const workspaceId = shellStore.getState().activeWorkspaceId;

    if (workspaceId === null) {
        return;
    }

    const { nodes, fold } = docsStore.getState();

    for (const path of docFolderPaths(nodes)) {
        fold(workspaceId, path, true);
    }
}
