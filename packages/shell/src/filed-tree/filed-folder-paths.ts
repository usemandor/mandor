import type { FiledNode } from './filed-node.js';

/** The path of every folder of a tree, at every depth. */
export function filedFolderPaths<N extends FiledNode<N>>(nodes: readonly N[]): string[] {
    return nodes.flatMap((node) =>
        node.children === undefined ? [] : [node.path, ...filedFolderPaths<N>(node.children)],
    );
}
