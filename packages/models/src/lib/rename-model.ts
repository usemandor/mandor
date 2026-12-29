import type { ModelNode } from '@mandor/schema';
import { bridge, fireAndForget, originName, reloadPins, shellStore } from '@mandor/shell';

import { modelsStore } from '../models-store.js';
import { loadModelSchemas } from './load-model-schemas.js';
import { renamedPath } from './model-changes.js';
import { landingModel } from './model-landing.js';
import { isModelLeaf, type ModelLeaf } from './model-nodes.js';
import { modelResource } from './model-resource.js';
import { modelTree } from './model-tree.js';
import { cancelModelWrite, flushModelWrite, scheduleModelWrite } from './pending-model-write.js';

/** Moves what the window shows under one name of a model to another. */
function moveShown(workspaceId: string, from: ModelLeaf, name: string): void {
    const before = modelResource(originName(), workspaceId, from.name);
    const after = modelResource(originName(), workspaceId, name);
    const path = renamedPath(from.path, name);
    const store = modelsStore.getState();

    store.moveText(before, after);
    shellStore.getState().moveResource(before, after);
    store.setSelected(store.selected.map((each) => (each === from.path ? path : each)));
}

/** A rename disk refused: what was typed meanwhile goes to the file that is still there. */
function takeBackRename(workspaceId: string, node: ModelLeaf, to: string): void {
    const before = modelResource(originName(), workspaceId, node.name);

    cancelModelWrite(modelResource(originName(), workspaceId, to));
    moveShown(workspaceId, { ...node, name: to, path: renamedPath(node.path, to) }, node.name);

    const kept = modelsStore.getState().texts[before];

    if (kept !== undefined) {
        scheduleModelWrite(before, kept, (code) => {
            modelsStore.getState().setError(code);
        });
    }
}

async function renameFolder(workspaceId: string, path: string, title: string): Promise<void> {
    await modelTree.write(workspaceId, [
        {
            change: { kind: 'rename', path, name: title },
            write: () => bridge.model.renameFolder({ workspaceId, folder: path, name: title }),
        },
    ]);
}

/**
 * Gives a model another name, on screen at once, its tabs with it. Disk makes every schema call
 * it by the new one; a name it refuses goes back and the notice keeps what was typed. Scripts are
 * not rewritten: how many still say the old name is told.
 */
async function renameModel(workspaceId: string, node: ModelLeaf, to: string): Promise<void> {
    const before = modelResource(originName(), workspaceId, node.name);
    const after = modelResource(originName(), workspaceId, to);
    let stale = 0;

    const written = modelTree.write(workspaceId, [
        {
            change: { kind: 'rename', path: node.path, name: to },
            write: async () => {
                await flushModelWrite(before);

                const result = await bridge.model.rename({ workspaceId, name: node.name, to });

                stale = result.ok ? result.value.review.length : 0;

                return result;
            },
        },
    ]);

    landingModel(after, written);
    moveShown(workspaceId, node, to);

    if (!(await written)) {
        takeBackRename(workspaceId, node, to);

        return;
    }

    fireAndForget(reloadPins(workspaceId));

    if (modelsStore.getState().schemasOf === workspaceId) {
        fireAndForget(loadModelSchemas(workspaceId));
    }

    if (stale > 0) {
        modelsStore.getState().setStale({ workspaceId, name: to, count: stale });
    }
}

/** Renames a line of the tree: a folder by its title, a model by its name. */
export async function renameModelLine(
    workspaceId: string,
    node: ModelNode,
    name: string,
): Promise<void> {
    if (node.title === name) {
        return;
    }

    if (node.kind === 'folder') {
        await renameFolder(workspaceId, node.path, name);

        return;
    }

    if (isModelLeaf(node)) {
        await renameModel(workspaceId, node, name);
    }
}
