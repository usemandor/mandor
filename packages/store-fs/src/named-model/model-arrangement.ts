import { moveTreeNode, type TreeMove } from '../tree/move-tree-node.js';
import { readFolderTree } from '../tree/read-tree.js';
import {
    createTreeFolder,
    deleteTreeFolder,
    type NewTreeFolder,
    renameTreeFolder,
} from '../tree/tree-folder.js';
import { orderTreeLevel } from '../tree/tree-order.js';
import { type ModelNode, modelsSpace } from './models-space.js';

/** The models of a workspace with their folders, each level in its order. */
export function readModelTree(root: string, workspaceId: string): Promise<ModelNode[]> {
    return readFolderTree(modelsSpace(root, workspaceId));
}

/** Makes an empty folder of models under `parent` and answers with the path it took. */
export function createModelFolder(
    root: string,
    workspaceId: string,
    parent: string,
    folder: NewTreeFolder,
): Promise<string> {
    return createTreeFolder(modelsSpace(root, workspaceId), parent, folder);
}

/** Gives a folder of models another name. Its id, and so its path, stays. */
export function renameModelFolder(
    root: string,
    workspaceId: string,
    path: string,
    name: string,
): Promise<void> {
    return renameTreeFolder(modelsSpace(root, workspaceId), path, name);
}

/** Removes a folder of models with everything in it. */
export function deleteModelFolder(root: string, workspaceId: string, path: string): Promise<void> {
    return deleteTreeFolder(modelsSpace(root, workspaceId), path);
}

/** Moves a model or a folder of models, and answers with the path it ends at. */
export function moveModelNode(root: string, workspaceId: string, move: TreeMove): Promise<string> {
    return moveTreeNode(modelsSpace(root, workspaceId), move);
}

/** The order of a whole level of models as asked: file names and folder ids. */
export function orderModelLevel(
    root: string,
    workspaceId: string,
    folder: string,
    keys: readonly string[],
): Promise<void> {
    return orderTreeLevel(modelsSpace(root, workspaceId), folder, keys);
}
