import { useOpenFolders } from '../hooks/useOpenFolders.js';
import { filedLines, type FiledLine } from './filed-lines.js';
import type { FiledNode } from './filed-node.js';
import type { FiledTree } from './filed-tree-shape.js';
import { useDrawnFiled } from './useDrawnFiled.js';

/** The lines of the tree of a workspace on screen. */
export function useFiledLines<N extends FiledNode<N>>(
    tree: FiledTree<N>,
    workspaceId: string,
): FiledLine<N>[] {
    const nodes = useDrawnFiled(tree);
    const open = useOpenFolders(workspaceId, tree.area);

    return filedLines(nodes, open);
}
