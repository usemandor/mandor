import { leavesOf, type GridNode } from '@mandor/ipc';

import { nextGroupId } from './group-id.js';
import { mapLeaf } from './grid-leaf.js';

type Arrangement = { focused: string; grid: GridNode };

/**
 * Where a drag leaves the tree. While one group is maximised the view draws only that one, so what
 * it answers is that group, reordered or split: it goes back where the group stands and the rest of
 * the tree is not touched. `alone` is the group drawn on its own, or nothing while the view draws
 * the whole tree and its answer is the tree.
 */
export function placedArrangement(
    full: GridNode,
    alone: string | null,
    arranged: GridNode,
    focused: string,
): Arrangement {
    if (alone === null) {
        return { focused, grid: arranged };
    }

    // The view names a new group after the ones it draws, so a hidden one may own the name.
    const hidden = new Set(leavesOf(full).map((leaf) => leaf.id));
    const free = nextGroupId(full);

    hidden.delete(alone);

    const named = (id: string): string => (hidden.has(id) ? free : id);
    const own = renamed(arranged, named);

    return { focused: named(focused), grid: mapLeaf(full, alone, () => own) };
}

function renamed(node: GridNode, named: (id: string) => string): GridNode {
    if (node.kind === 'leaf') {
        return { ...node, id: named(node.id) };
    }

    return { ...node, children: node.children.map((child) => renamed(child, named)) };
}
