import type { ModelNode } from '@mandor/schema';
import { isCopy } from '@mandor/shell';

/** One model of the tree. */
export type ModelLeaf = Extract<ModelNode, { kind: 'model' }>;

export function isModelLeaf(node: ModelNode): node is ModelLeaf {
    return node.kind === 'model';
}

/** The models of a line: itself, or every model under it when it is a folder. */
export function modelsWithin(node: ModelNode): ModelLeaf[] {
    if (node.kind === 'folder') {
        return node.children.flatMap(modelsWithin);
    }

    return [node].filter(isModelLeaf);
}

/** The model of that name, if the tree lists it. */
export function modelNamed(nodes: readonly ModelNode[], name: string): ModelLeaf | undefined {
    return nodes.flatMap(modelsWithin).find((model) => model.name === name && !isCopy(model));
}

/** The names of every model of the tree. */
export function modelNames(nodes: readonly ModelNode[]): string[] {
    return nodes.flatMap(modelsWithin).map((model) => model.name);
}
