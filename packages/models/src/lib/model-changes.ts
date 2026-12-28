import { childPath, modelFileName, type ModelNode } from '@mandor/schema';
import { applyFiledChange, cutPath } from '@mandor/shell';

import type { ModelChange } from '../models.slice.js';

/** Where a model stands once it is called by another name: its file is called like it. */
export function renamedPath(path: string, name: string): string {
    return childPath(cutPath(path).parent, modelFileName(name));
}

/** A folder keeps its id and takes the title; a model takes the name, and its file with it. */
function named(node: ModelNode, name: string): ModelNode {
    if (node.kind === 'folder') {
        return node.title === name ? node : { ...node, title: name };
    }

    return node.name === name
        ? node
        : { ...node, name, title: name, path: renamedPath(node.path, name) };
}

/** The tree with one change done on it, a level read by title staying by title. */
export function applyModelChange(nodes: ModelNode[], change: ModelChange): ModelNode[] {
    return applyFiledChange(nodes, change, named);
}
