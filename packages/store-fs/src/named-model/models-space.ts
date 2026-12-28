import {
    IdError,
    MODEL_SUFFIX,
    modelNameOfFile,
    MODELS_ORDER_FILE,
    parseModelFile,
} from '@mandor/schema';

import { readDocument } from '../disk/read-document.js';
import type { TreeKind, TreeNode, TreeSpace } from '../tree/tree-space.js';

export type ModelLeaf = {
    kind: 'model';
    path: string;
    name: string;
    title: string;
    description?: string | undefined;
    duplicate?: true | undefined;
};

export type ModelNode = TreeNode<ModelLeaf>;

/**
 * A model that cannot be read stays in the tree: the others are still there, and opening it is
 * what tells why it does not open.
 */
async function modelLeaf(file: string, path: string, fileName: string): Promise<ModelLeaf> {
    const name = fileName.slice(0, -MODEL_SUFFIX.length);
    const read = await readDocument(file, parseModelFile);
    const description = read.ok ? read.value.description : undefined;
    const said = description === undefined ? {} : { description };

    return { kind: 'model', path, name, title: name, ...said };
}

function assertModelFile(fileName: string): void {
    if (modelNameOfFile(fileName) === undefined) {
        throw new IdError(fileName);
    }
}

/** The named JSON Schemas of a workspace, one file each, and their folders. */
const MODELS: TreeKind<ModelLeaf> = {
    dir: 'models',
    orderFile: MODELS_ORDER_FILE,
    isFile: (fileName) => modelNameOfFile(fileName) !== undefined,
    assertFile: assertModelFile,
    // Two names that differ in case are one file for half the machines.
    claimed: (name) => name.toLowerCase(),
    leaf: modelLeaf,
};

export function modelsSpace(root: string, workspaceId: string): TreeSpace<ModelLeaf> {
    return { kind: MODELS, root, workspaceId };
}
