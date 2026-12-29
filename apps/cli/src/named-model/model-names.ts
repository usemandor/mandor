import { type ModelNode, readModelTree } from '@mandor/store-fs';

function isModel(node: ModelNode): node is Extract<ModelNode, { kind: 'model' }> {
    return node.kind === 'model';
}

/** The names of the models of a tree, in any folder: the shared responses are no model. */
function namesIn(nodes: readonly ModelNode[]): string[] {
    return nodes.flatMap((node) => {
        if (node.kind === 'folder') {
            return namesIn(node.children);
        }

        return [node].filter(isModel).map(({ name }) => name);
    });
}

/** The names of the models of a workspace, in the order of its tree. */
export async function modelNames(root: string, workspaceId: string): Promise<string[]> {
    return namesIn(await readModelTree(root, workspaceId));
}
