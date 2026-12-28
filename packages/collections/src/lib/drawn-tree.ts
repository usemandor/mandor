import type { CollectionNode } from '@mandor/schema';
import { drawnChanges, isWithin, leftPath, madePath, type PendingOf } from '@mandor/shell';

import { nodeAt } from './node-at.js';
import { applyTreeChange, type TreeChange } from './tree-change.js';

/** A change painted on screen that main has not confirmed, and the workspace it was made in. */
export type PendingChange = PendingOf<TreeChange>;

/** The tree on screen: the one read off the disk with what still waits for main done on it. */
export function drawnTree(
    read: CollectionNode[],
    treeOf: string | null,
    pending: readonly PendingChange[],
): CollectionNode[] {
    return drawnChanges(read, treeOf, pending, applyTreeChange);
}

type Waiting = { pending: readonly PendingChange[] };

/** Whether the disk does not hold this path yet: nothing may be read off it until it does. */
export function isOnItsWay({ pending }: Waiting, path: string): boolean {
    return pending.some(({ change }) => {
        const made = madePath(change);

        return made !== null && isWithin(path, made);
    });
}

/** The tree as a tab reads it: what is drawn, what was read, and what waits for main. */
export type TabTree = Waiting & { nodes: CollectionNode[]; read: CollectionNode[] };

/**
 * The node a tab is open on. One being taken away, or away from there, is still what the tab
 * shows until main answers: then the tab is blanked, or follows it.
 */
export function tabNode(state: TabTree, path: string): CollectionNode | null {
    const goes = state.pending.some(({ change }) => {
        const left = leftPath(change);

        return left !== null && isWithin(path, left);
    });

    return nodeAt(state.nodes, path) ?? (goes ? nodeAt(state.read, path) : null);
}
