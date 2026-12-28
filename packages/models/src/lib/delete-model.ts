import type { DeletedThing } from '@mandor/ipc';
import type { ModelNode } from '@mandor/schema';
import {
    bridge,
    cutPath,
    deleteFiled,
    originName,
    shellStore,
    type FiledHold,
    type FiledLeaves,
    isCopy,
} from '@mandor/shell';

import { modelsStore } from '../models-store.js';
import { modelsWithin } from './model-nodes.js';
import { modelResource } from './model-resource.js';
import { modelTree } from './model-tree.js';
import { cancelModelWrite, holdModelWrite } from './pending-model-write.js';

const LEAVES: FiledLeaves<ModelNode> = {
    isLeaf: (node) => node.kind === 'model',
    remove: removeModel,
    hold: holdModels,
};

/**
 * Deletes models and folders: their rows leave the tree at once. The tabs stay open, marked as
 * looking at nothing; what calls a deleted model is left as it was.
 */
export function deleteModelLines(
    workspaceId: string,
    lines: readonly ModelNode[],
): Promise<boolean> {
    return deleteFiled(modelTree, LEAVES, workspaceId, lines);
}

/** How a line is asked back by the undo of the notice. */
export function modelThing(workspaceId: string, node: ModelNode): DeletedThing {
    return { area: 'model', workspaceId, name: lineName(node) };
}

/** A model is asked back by its name, a folder by the id it is filed under. */
function lineName(node: ModelNode): string {
    if (node.kind === 'folder') {
        return cutPath(node.path).key;
    }

    return node.name;
}

/** A copy is told by its folder: its name alone reaches the other file. */
function removeModel(workspaceId: string, node: ModelNode) {
    const { name } = node as Extract<ModelNode, { kind: 'model' }>;
    const folder = isCopy(node) ? { folder: cutPath(node.path).parent } : {};

    return bridge.model.delete({ workspaceId, name, ...folder });
}

/** The text and tabs of a name belong to its model, never to a copy of it. */
function holdModels(workspaceId: string, node: ModelNode): FiledHold {
    const own = modelsWithin(node).filter((model) => !isCopy(model));
    const held = own.map(({ name }) => {
        const resource = modelResource(originName(), workspaceId, name);

        return { resource, release: holdModelWrite(resource) };
    });

    return {
        written: () => {
            for (const { resource } of held) {
                // Typed while the deletion was out: there is no file left to write it to.
                cancelModelWrite(resource);
                shellStore.getState().removeResource(resource);
                modelsStore.getState().forgetText(resource);
            }

            modelsStore.getState().forgetSchemas();
        },
        takeBack: () => {
            held.forEach(({ release }) => {
                release();
            });
        },
    };
}
