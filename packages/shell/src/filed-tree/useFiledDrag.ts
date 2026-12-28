import { actedPaths } from '../tree/acted-paths.js';
import type { PathNode } from '../tree/tree-paths.js';
import { useTreeRowDrag, type RowDropMark, type TreeRowDrag } from '../tree/useTreeRowDrag.js';
import type { FiledTree } from './filed-tree-shape.js';

type FiledDrag<N> = Pick<TreeRowDrag<N>, 'level' | 'mode' | 'node'> & { workspaceId: string };

/** A row of a tree as something to take and to drop on. */
export function useFiledDrag<N extends PathNode<N>>(
    tree: FiledTree<N>,
    element: HTMLElement | null,
    { level, mode, node, workspaceId }: FiledDrag<N>,
): RowDropMark | null {
    return useTreeRowDrag<N>(element, {
        tree: tree.area,
        level,
        mode,
        node,
        nodes: tree.drawn,
        taken: () => actedPaths(tree.store.getState().selected, node.path),
        place: (dragged, spot) => {
            tree.placeDrawn(workspaceId, dragged, spot);
        },
    });
}
