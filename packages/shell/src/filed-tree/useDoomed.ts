import { useStore } from 'zustand';

import { topmostNodes } from '../tree/topmost-nodes.js';
import type { PathNode } from '../tree/tree-paths.js';
import type { FiledTree } from './filed-tree-shape.js';

/** The lines the question before deleting is about, a folder speaking for what it holds. */
export function useDoomed<N extends PathNode<N>>(tree: FiledTree<N>): readonly N[] {
    const deleting = useStore(tree.store, (state) => state.deleting);
    const nodes = useStore(tree.store, (state) => state.nodes);

    return topmostNodes(nodes, deleting ?? []);
}
