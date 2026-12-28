import { useStore } from 'zustand';

import { usePinnedKeys } from '../hooks/usePinnedKeys.js';
import type { FiledTree } from './filed-tree-shape.js';

/** The tree with what is pinned on top of each level: the order every part of it reads. */
export function useDrawnFiled<N extends { path: string }>(tree: FiledTree<N>): readonly N[] {
    const nodes = useStore(tree.store, (state) => state.nodes);

    return tree.pins.drawn(nodes, usePinnedKeys(tree.area));
}
