import { byDocTitle, type DocNode } from '@mandor/schema';
import { applyChange, cutPath, siblingsIn, type TreeWords } from '@mandor/shell';

import type { DocChange } from '../docs.slice.js';

const WORDS: TreeWords<DocNode> = {
    named: (node, title) => (node.title === title ? node : { ...node, title }),
};

/** How two lines of a level nobody ordered stand: by title, and by the key they are filed under. */
function byLine(one: DocNode, other: DocNode): number {
    return byDocTitle(
        { name: cutPath(one.path).key, title: one.title },
        { name: cutPath(other.path).key, title: other.title },
    );
}

function isByTitle(level: readonly DocNode[]): boolean {
    return level.every((node, at) => at === 0 || byLine(level[at - 1] ?? node, node) <= 0);
}

/** The level `parent` of the tree put in title order. */
function resorted(nodes: DocNode[], parent: string): DocNode[] {
    if (parent === '') {
        return nodes.toSorted(byLine);
    }

    return nodes.map((node) => {
        if (node.kind === 'doc' || !`${parent}/`.startsWith(`${node.path}/`)) {
            return node;
        }

        const inner = node.path === parent ? '' : parent;

        return { ...node, children: resorted(node.children, inner) };
    });
}

/** The level a change can put out of title order: the one that gains a line or a new name. */
function levelOf(change: DocChange): string | null {
    if (change.kind === 'add') {
        return change.parent;
    }

    return 'name' in change ? cutPath(change.path).parent : null;
}

/**
 * The tree with one change done on it. A level that read by title goes on reading by title, which
 * is what the disk does with one nobody ordered.
 */
export function applyDocChange(nodes: DocNode[], change: DocChange): DocNode[] {
    const changed = applyChange<DocNode, DocChange['kind']>(nodes, change, WORDS);
    const level = levelOf(change);

    if (level === null || !isByTitle(siblingsIn(nodes, level))) {
        return changed;
    }

    return resorted(changed, level);
}
