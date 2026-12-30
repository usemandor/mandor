import type { ModelNode } from '@mandor/schema';
import { isCopy } from '@mandor/shell';

/** One model of the tree. */
export type ModelLeaf = Extract<ModelNode, { kind: 'model' }>;

/** One shared response of the tree. */
export type ResponseLeaf = Extract<ModelNode, { kind: 'response' }>;

/** What a line that is no folder holds. */
export type ComponentLeaf = ModelLeaf | ResponseLeaf;

export type ComponentKind = ComponentLeaf['kind'];

export function isModelLeaf(node: ModelNode): node is ModelLeaf {
    return node.kind === 'model';
}

function isResponseLeaf(node: ModelNode): node is ResponseLeaf {
    return node.kind === 'response';
}

/** The components of a line: itself, or every one under it when it is a folder. */
export function leavesWithin(node: ModelNode): ComponentLeaf[] {
    if (node.kind === 'folder') {
        return node.children.flatMap(leavesWithin);
    }

    return [node];
}

export function modelsWithin(node: ModelNode): ModelLeaf[] {
    return leavesWithin(node).filter(isModelLeaf);
}

export function responsesWithin(node: ModelNode): ResponseLeaf[] {
    return leavesWithin(node).filter(isResponseLeaf);
}

/** The model of that name, if the tree lists it. */
export function modelNamed(nodes: readonly ModelNode[], name: string): ModelLeaf | undefined {
    return nodes.flatMap(modelsWithin).find((model) => model.name === name && !isCopy(model));
}

/** The shared response of that name, if the tree lists it. */
export function responseNamed(nodes: readonly ModelNode[], name: string): ResponseLeaf | undefined {
    return nodes
        .flatMap(responsesWithin)
        .find((response) => response.name === name && !isCopy(response));
}

/** The names of every model of the tree. */
export function modelNames(nodes: readonly ModelNode[]): string[] {
    return nodes.flatMap(modelsWithin).map((model) => model.name);
}

/** The names of every shared response of the tree: a list of its own, apart from the models. */
export function responseNames(nodes: readonly ModelNode[]): string[] {
    return nodes.flatMap(responsesWithin).map((response) => response.name);
}
