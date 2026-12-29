import { type ComponentKind, type ModelNode, readModelTree } from '@mandor/store-fs';

/** The names one kind goes by in a tree, in any folder. */
function namesIn(nodes: readonly ModelNode[], kind: ComponentKind): string[] {
    return nodes.flatMap((node) => {
        if (node.kind === 'folder') {
            return namesIn(node.children, kind);
        }

        return node.kind === kind ? [node.name] : [];
    });
}

/** The names of the models or shared responses of a workspace, in the order of its tree. */
export async function componentNames(
    root: string,
    workspaceId: string,
    kind: ComponentKind,
): Promise<string[]> {
    return namesIn(await readModelTree(root, workspaceId), kind);
}

/** The names of the models of a workspace: the shared responses are no model. */
export function modelNames(root: string, workspaceId: string): Promise<string[]> {
    return componentNames(root, workspaceId, 'model');
}
