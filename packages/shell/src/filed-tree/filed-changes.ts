import { byDocTitle } from '@mandor/schema';

import { applyChange } from '../tree/apply-change.js';
import type { TreeChange } from '../tree/tree-change.js';
import { cutPath, siblingsIn } from '../tree/tree-paths.js';
import type { FiledNode } from './filed-node.js';

/** How two lines of a level nobody ordered stand: by title, and by the key they are filed under. */
function byLine<N extends FiledNode<N>>(one: N, other: N): number {
    return byDocTitle(
        { name: cutPath(one.path).key, title: one.title },
        { name: cutPath(other.path).key, title: other.title },
    );
}

function isByTitle<N extends FiledNode<N>>(level: readonly N[]): boolean {
    return level.every((node, at) => at === 0 || byLine(level[at - 1] ?? node, node) <= 0);
}

/** The level `parent` of the tree put in title order. */
function resorted<N extends FiledNode<N>>(nodes: N[], parent: string): N[] {
    if (parent === '') {
        return nodes.toSorted(byLine);
    }

    return nodes.map((node) => {
        if (node.children === undefined || !`${parent}/`.startsWith(`${node.path}/`)) {
            return node;
        }

        const inner = node.path === parent ? '' : parent;

        return { ...node, children: resorted(node.children as N[], inner) };
    });
}

/** The level a change can put out of title order: the one that gains a line or a new name. */
function levelOf<N>(change: TreeChange<N>): string | null {
    if (change.kind === 'add') {
        return change.parent;
    }

    return 'name' in change ? cutPath(change.path).parent : null;
}

/**
 * The tree with one change done on it. A level that read by title goes on reading by title, which
 * is what the disk does with one nobody ordered. `named` says what a node becomes by another name.
 */
export function applyFiledChange<N extends FiledNode<N>>(
    nodes: N[],
    change: TreeChange<N>,
    named: (node: N, name: string) => N,
): N[] {
    const changed = applyChange<N, TreeChange<N>['kind']>(nodes, change, { named });
    const level = levelOf(change);

    if (level === null || !isByTitle(siblingsIn(nodes, level))) {
        return changed;
    }

    return resorted(changed, level);
}
