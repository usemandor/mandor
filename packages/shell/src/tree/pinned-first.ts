import type { PathNode } from './tree-paths.js';

/**
 * A tree as it is drawn with pins: in every level what is pinned on top, and each of the two
 * groups in the order it had. A level nothing moved in is the very same list.
 */
export function pinnedFirst<N extends PathNode<N>>(
    nodes: readonly N[],
    isPinned: (node: N) => boolean,
): readonly N[] {
    const inside = nodes.map((node) => withPinnedFirst(node, isPinned));
    const drawn = [
        ...inside.filter((node) => isPinned(node)),
        ...inside.filter((node) => !isPinned(node)),
    ];

    return drawn.every((node, at) => node === nodes[at]) ? nodes : drawn;
}

function withPinnedFirst<N extends PathNode<N>>(node: N, isPinned: (node: N) => boolean): N {
    if (node.children === undefined) {
        return node;
    }

    const children = pinnedFirst(node.children, isPinned);

    return children === node.children ? node : { ...node, children };
}
