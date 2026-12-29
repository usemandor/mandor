import type { DeletedThing } from '@mandor/ipc';
import type { ModelNode } from '@mandor/schema';
import {
    cutPath,
    deleteFiled,
    originName,
    shellStore,
    type FiledHold,
    type FiledLeaves,
    isCopy,
} from '@mandor/shell';

import { modelsStore } from '../models-store.js';
import { LEAF_KINDS } from './leaf-kinds.js';
import { leavesWithin, type ComponentLeaf } from './model-nodes.js';
import { modelTree } from './model-tree.js';

const LEAVES: FiledLeaves<ModelNode> = {
    isLeaf: (node) => node.kind !== 'folder',
    remove: removeLeaf,
    hold: holdLeaves,
};

/**
 * Deletes components and folders: their rows leave the tree at once. The tabs stay open, marked as
 * looking at nothing; what calls a deleted one is left as it was.
 */
export function deleteModelLines(
    workspaceId: string,
    lines: readonly ModelNode[],
): Promise<boolean> {
    return deleteFiled(modelTree, LEAVES, workspaceId, lines);
}

/** A folder is filed with the models whatever it holds. */
const AREAS = { folder: 'model', model: 'model', response: 'response' } as const;

/** How a line is asked back by the undo of the notice. */
export function modelThing(workspaceId: string, node: ModelNode): DeletedThing {
    return { area: AREAS[node.kind], workspaceId, name: lineName(node) };
}

/** A component is asked back by its name, a folder by the id it is filed under. */
function lineName(node: ModelNode): string {
    if (node.kind === 'folder') {
        return cutPath(node.path).key;
    }

    return node.name;
}

/** A copy is told by its folder: its name alone reaches the other file. */
function removeLeaf(workspaceId: string, node: ModelNode) {
    const { kind, name } = node as ComponentLeaf;
    const folder = isCopy(node) ? { folder: cutPath(node.path).parent } : {};

    return LEAF_KINDS[kind].remove({ workspaceId, name, ...folder });
}

/** The text and tabs of a name belong to its component, never to a copy of it. */
function holdLeaves(workspaceId: string, node: ModelNode): FiledHold {
    const own = leavesWithin(node).filter((leaf) => !isCopy(leaf));
    const held = own.map(({ kind, name }) => {
        const { cancel, hold, resourceOf } = LEAF_KINDS[kind];
        const resource = resourceOf(originName(), workspaceId, name);

        return { resource, cancel, release: hold(resource) };
    });

    return {
        written: () => {
            for (const { cancel, resource } of held) {
                // Typed while the deletion was out: there is no file left to write it to.
                cancel(resource);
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
