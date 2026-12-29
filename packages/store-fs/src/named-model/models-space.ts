import {
    IdError,
    MODEL_SUFFIX,
    type ModelNode as SchemaModelNode,
    modelNameOfFile,
    MODELS_ORDER_FILE,
    parseModelFile,
    parseResponseFile,
    RESPONSE_SUFFIX,
    responseNameOfFile,
} from '@mandor/schema';

import { readDocument } from '../disk/read-document.js';
import type { TreeKind, TreeNode, TreeSpace } from '../tree/tree-space.js';

export type ModelLeaf = Extract<SchemaModelNode, { kind: 'model' | 'response' }>;

export type ModelNode = TreeNode<ModelLeaf>;

/** The description of a file as a row of the tree says it; no key without one. */
function saidOf({ description }: { description?: string | undefined }): { description?: string } {
    return description === undefined ? {} : { description };
}

/**
 * A model that cannot be read stays in the tree: the others are still there, and opening it is
 * what tells why it does not open.
 */
async function modelLeaf(file: string, path: string, fileName: string): Promise<ModelLeaf> {
    const name = fileName.slice(0, -MODEL_SUFFIX.length);
    const read = await readDocument(file, parseModelFile);

    return { kind: 'model', path, name, title: name, ...(read.ok ? saidOf(read.value) : {}) };
}

/** A shared response is told by its status too; one nobody can read has none. */
async function responseLeaf(file: string, path: string, fileName: string): Promise<ModelLeaf> {
    const name = fileName.slice(0, -RESPONSE_SUFFIX.length);
    const read = await readDocument(file, parseResponseFile);
    const said = read.ok ? { status: read.value.status, ...saidOf(read.value) } : { status: '' };

    return { kind: 'response', path, name, title: name, ...said };
}

function isComponentFile(fileName: string): boolean {
    return modelNameOfFile(fileName) !== undefined || responseNameOfFile(fileName) !== undefined;
}

function assertComponentFile(fileName: string): void {
    if (!isComponentFile(fileName)) {
        throw new IdError(fileName);
    }
}

function leafOf(file: string, path: string, fileName: string): Promise<ModelLeaf> {
    const read = modelNameOfFile(fileName) === undefined ? responseLeaf : modelLeaf;

    return read(file, path, fileName);
}

/**
 * The named JSON Schemas of a workspace and its shared responses, one file each, in the same
 * folders.
 */
const MODELS: TreeKind<ModelLeaf> = {
    dir: 'models',
    orderFile: MODELS_ORDER_FILE,
    isFile: isComponentFile,
    assertFile: assertComponentFile,
    // Two names that differ in case are one file for half the machines. A model and a response
    // of one name are two files.
    claimed: ({ kind, name }) => `${kind}:${name.toLowerCase()}`,
    leaf: leafOf,
};

export function modelsSpace(root: string, workspaceId: string): TreeSpace<ModelLeaf> {
    return { kind: MODELS, root, workspaceId };
}
