import type { ModelNode } from '@mandor/schema';
import { closeTabsOf, originName, type FiledLine, type FiledView, isCopy } from '@mandor/shell';
import type { RowActivation } from '@mandor/ui';

import { modelsStore } from '../models-store.js';
import { deleteModelLines } from './delete-model.js';
import { modelLineOf } from './model-line-of.js';
import { modelResource } from './model-resource.js';
import { modelTree } from './model-tree.js';
import { openModel } from './open-model.js';
import { renameModelLine } from './rename-model.js';

/** A folder opens or closes, a model opens its tab, beside with Alt. A copy opens nothing. */
function activate(
    workspaceId: string,
    line: FiledLine<ModelNode>,
    activation: RowActivation,
): void {
    const { node } = line;

    if (node.kind === 'folder') {
        modelsStore.getState().fold(workspaceId, node.path, line.expanded === true);

        return;
    }

    if (isCopy(node)) {
        return;
    }

    openModel(node.name, { workspaceId, aside: activation.altKey, preview: !activation.keep });
}

/** Whether a line made a moment ago still holds nothing of anybody. */
function isUntouched(workspaceId: string, node: ModelNode): boolean {
    if (node.kind === 'folder') {
        return node.children.length === 0;
    }

    const resource = modelResource(originName(), workspaceId, node.name);

    return (modelsStore.getState().texts[resource]?.schema ?? '') === '';
}

/**
 * Escape on the name field. A model or folder made a moment ago with nothing in it is taken back,
 * tab and all; any other field only closes.
 */
async function cancelNaming(workspaceId: string, node: ModelNode): Promise<void> {
    const store = modelsStore.getState();
    const takenBack = store.justMade && isUntouched(workspaceId, node);

    store.setRenaming(null);

    if (!takenBack) {
        return;
    }

    if (node.kind === 'model') {
        closeTabsOf(modelResource(originName(), workspaceId, node.name));
    }

    await deleteModelLines(workspaceId, [node]);
}

/** How the tree of models answers a press, a rename and an Escape. */
export const modelTreeView: FiledView<ModelNode> = {
    tree: modelTree,
    part: 'model',
    lineOf: modelLineOf,
    activate,
    // A copy has no name of its own to give: its file is told apart only by its folder.
    renamable: (node) => !isCopy(node),
    rename: renameModelLine,
    cancelNaming,
};
