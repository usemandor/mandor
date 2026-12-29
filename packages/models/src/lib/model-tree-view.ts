import type { ModelNode } from '@mandor/schema';
import { closeTabsOf, originName, type FiledLine, type FiledView, isCopy } from '@mandor/shell';
import type { RowActivation } from '@mandor/ui';

import { modelsStore } from '../models-store.js';
import { deleteModelLines } from './delete-model.js';
import { LEAF_KINDS } from './leaf-kinds.js';
import { modelLineOf } from './model-line-of.js';
import type { ComponentKind, ComponentLeaf } from './model-nodes.js';
import { modelTree } from './model-tree.js';
import { renameModelLine } from './rename-model.js';

/** A folder opens or closes, a component opens its tab, beside with Alt. A copy opens nothing. */
function activate(
    workspaceId: string,
    line: FiledLine<ModelNode>,
    activation: RowActivation,
): void {
    const { node } = line;

    if (node.kind === 'folder') {
        modelTree.fold(workspaceId, node.path, line.expanded === true);

        return;
    }

    if (isCopy(node)) {
        return;
    }

    const { open } = LEAF_KINDS[node.kind];

    open(node.name, { workspaceId, aside: activation.altKey, preview: !activation.keep });
}

/** Whether a component made a moment ago is as it was born. */
const UNTOUCHED: Record<ComponentKind, (workspaceId: string, node: ComponentLeaf) => boolean> = {
    model: (workspaceId, node) => {
        const resource = LEAF_KINDS.model.resourceOf(originName(), workspaceId, node.name);

        return (modelsStore.getState().texts[resource]?.schema ?? '') === '';
    },
    response: (workspaceId, node) => {
        const resource = LEAF_KINDS.response.resourceOf(originName(), workspaceId, node.name);

        return (modelsStore.getState().answers[resource]?.body ?? '') === '';
    },
};

/** Whether a line made a moment ago still holds nothing of anybody. */
function isUntouched(workspaceId: string, node: ModelNode): boolean {
    if (node.kind === 'folder') {
        return node.children.length === 0;
    }

    return UNTOUCHED[node.kind](workspaceId, node);
}

/**
 * Escape on the name field. A component or folder made a moment ago with nothing in it is taken
 * back, tab and all; any other field only closes.
 */
async function cancelNaming(workspaceId: string, node: ModelNode): Promise<void> {
    const store = modelsStore.getState();
    const takenBack = store.justMade && isUntouched(workspaceId, node);

    store.setRenaming(null);

    if (!takenBack) {
        return;
    }

    if (node.kind !== 'folder') {
        closeTabsOf(LEAF_KINDS[node.kind].resourceOf(originName(), workspaceId, node.name));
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
