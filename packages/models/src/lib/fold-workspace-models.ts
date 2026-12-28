import type { ModelNode } from '@mandor/schema';
import { shellStore } from '@mandor/shell';

import { modelsStore } from '../models-store.js';

function folderPaths(nodes: readonly ModelNode[]): string[] {
    return nodes.flatMap((node) => {
        if (node.kind !== 'folder') {
            return [];
        }

        return [node.path, ...folderPaths(node.children)];
    });
}

/** Closes every folder of the models of the open workspace. */
export function foldWorkspaceModels(): void {
    const workspaceId = shellStore.getState().activeWorkspaceId;

    if (workspaceId === null) {
        return;
    }

    const { nodes, fold } = modelsStore.getState();

    for (const path of folderPaths(nodes)) {
        fold(workspaceId, path, true);
    }
}
