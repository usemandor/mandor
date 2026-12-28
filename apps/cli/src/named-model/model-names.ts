import { type ModelNode, readModelTree } from '@mandor/store-fs';

/** The names of the models of a tree, in any folder. */
function namesIn(nodes: readonly ModelNode[]): string[] {
    return nodes.flatMap((node) => ('children' in node ? namesIn(node.children) : [node.name]));
}

/** The names of the models of a workspace, in the order of its tree. */
export async function modelNames(root: string, workspaceId: string): Promise<string[]> {
    return namesIn(await readModelTree(root, workspaceId));
}
