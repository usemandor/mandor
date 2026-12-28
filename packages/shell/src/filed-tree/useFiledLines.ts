import { useStore } from 'zustand';

import { filedLines, type FiledLine } from './filed-lines.js';
import type { FiledNode } from './filed-node.js';
import type { FiledTree } from './filed-tree-shape.js';
import { useDrawnFiled } from './useDrawnFiled.js';

/** A workspace nobody folded anything in, shared so the selector keeps answering the same thing. */
const NOTHING_FOLDED: readonly string[] = [];

/** The lines of the tree of a workspace on screen. */
export function useFiledLines<N extends FiledNode<N>>(
    tree: FiledTree<N>,
    workspaceId: string,
): FiledLine<N>[] {
    const nodes = useDrawnFiled(tree);
    const folded = useStore(tree.store, (state) => state.folded[workspaceId] ?? NOTHING_FOLDED);

    return filedLines(nodes, folded);
}
