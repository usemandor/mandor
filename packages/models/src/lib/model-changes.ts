import { childPath, modelFileName, responseFileName, type ModelNode } from '@mandor/schema';
import { applyFiledChange, cutPath } from '@mandor/shell';

import type { ModelChange } from '../models.slice.js';
import type { ComponentKind } from './model-nodes.js';

const FILE_NAMES: Record<ComponentKind, (name: string) => string> = {
    model: modelFileName,
    response: responseFileName,
};

/** Where a component stands once it is called by another name: its file is called like it. */
export function renamedPath(path: string, name: string, kind: ComponentKind = 'model'): string {
    return childPath(cutPath(path).parent, FILE_NAMES[kind](name));
}

/** A folder keeps its id and takes the title; a component takes the name, and its file too. */
function named(node: ModelNode, name: string): ModelNode {
    if (node.kind === 'folder') {
        return node.title === name ? node : { ...node, title: name };
    }

    return node.name === name
        ? node
        : { ...node, name, title: name, path: renamedPath(node.path, name, node.kind) };
}

/** The tree with one change done on it, a level read by title staying by title. */
export function applyModelChange(nodes: ModelNode[], change: ModelChange): ModelNode[] {
    return applyFiledChange(nodes, change, named);
}
