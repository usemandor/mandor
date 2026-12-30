import type { ChangeKind, Changes, TreeChange } from './tree-change.js';
import { cutPath, isWithin, treeNodeAt, type PathNode } from './tree-paths.js';

/** How the nodes of one tree are told apart, beyond where they sit. */
export type TreeWords<N> = {
    /** The node wearing another name: the very same one when it already does. */
    named: (node: N, name: string) => N;
    /** What a node becomes by sitting at the path it moved to, if anything but its path. */
    filed?: ((node: N) => N) | undefined;
    /** Where a new node goes among its siblings; without it, last. */
    arrival?: ((siblings: readonly N[], node: N) => number) | undefined;
};

type Words<N> = TreeWords<N>;

/** The nodes with each one passed through `swap`; the very same list when none came out other. */
function swapped<N>(nodes: N[], swap: (node: N) => N): N[] {
    const next = nodes.map(swap);

    return next.every((node, at) => node === nodes[at]) ? nodes : next;
}

/** Edits what the folder `parent` holds, leaving every other branch the object it was. */
function inside<N extends PathNode<N>>(
    nodes: N[],
    parent: string,
    edit: (siblings: N[]) => N[],
): N[] {
    if (parent === '') {
        return edit(nodes);
    }

    return swapped(nodes, (node) => {
        if (node.children === undefined || !isWithin(parent, node.path)) {
            return node;
        }

        const held = node.children as N[];
        const children = inside(held, node.path === parent ? '' : parent, edit);

        return children === held ? node : { ...node, children };
    });
}

function without<N extends PathNode<N>>(nodes: N[], path: string): N[] {
    return inside(nodes, cutPath(path).parent, (siblings) =>
        siblings.some((node) => node.path === path)
            ? siblings.filter((node) => node.path !== path)
            : siblings,
    );
}

/** The node under its new path, and everything it holds under it. */
function movedTo<N extends PathNode<N>>(node: N, to: string, words: Words<N>): N {
    if (node.path === to) {
        return node;
    }

    const at = { ...node, path: to };
    const children = node.children?.map((child) =>
        movedTo(child, `${to}${child.path.slice(node.path.length)}`, words),
    );
    const moved = children === undefined ? at : { ...at, children };

    return words.filed?.(moved) ?? moved;
}

function placed<N extends PathNode<N>>(
    nodes: N[],
    { before, from, parent, to }: Changes<N>['place'],
    words: Words<N>,
): N[] {
    const node = treeNodeAt(nodes, from);

    if (node === null || (parent !== '' && treeNodeAt(nodes, parent) === null)) {
        return nodes;
    }

    const moved = movedTo(node, to, words);

    return inside(without(nodes, from), parent, (siblings) => {
        const found = siblings.findIndex(({ path }) => cutPath(path).key === before);
        const at = found < 0 ? siblings.length : found;

        return [...siblings.slice(0, at), moved, ...siblings.slice(at)];
    });
}

function joined<N>(siblings: N[], node: N, words: Words<N>): N[] {
    const at = words.arrival?.(siblings, node) ?? siblings.length;

    return [...siblings.slice(0, at), node, ...siblings.slice(at)];
}

/** The tree with each kind of change done on it. */
const APPLIED: {
    [K in ChangeKind]: <N extends PathNode<N>>(
        nodes: N[],
        change: Changes<N>[K],
        words: Words<N>,
    ) => N[];
} = {
    add: (nodes, { node, parent }, words) =>
        inside(nodes, parent, (siblings) =>
            siblings.some(({ path }) => path === node.path)
                ? siblings
                : joined(siblings, node, words),
        ),
    rename: (nodes, { name, path }, words) =>
        inside(nodes, cutPath(path).parent, (siblings) =>
            swapped(siblings, (node) => (node.path === path ? words.named(node, name) : node)),
        ),
    remove: (nodes, { path }) => without(nodes, path),
    place: placed,
};

/**
 * The tree with one change done on it. A tree that already holds it, or lacks what it is about,
 * stays the very same list.
 */
export function applyChange<N extends PathNode<N>, K extends ChangeKind>(
    nodes: N[],
    change: TreeChange<N, K>,
    words: TreeWords<N>,
): N[] {
    return APPLIED[change.kind](nodes, change, words);
}
