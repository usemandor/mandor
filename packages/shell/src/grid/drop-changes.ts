import { leavesOf, type GridLeaf, type GridNode } from '@mandor/ipc';

import type { Tab } from '../tab/tab.js';
import { pinnedFirst } from './leaf-pins.js';

/** One place something dragged could be let go on, as the view names it. */
export type Drop = {
    /** What is dragged: one tab, or the whole of its group when `panelId` is null. */
    from: { groupId: string; panelId: string | null };
    /** The group it would be let go on. */
    groupId: string;
    /** The content of the group, one of its tabs, the rest of its strip, or the edge of the grid. */
    kind: 'content' | 'edge' | 'header_space' | 'tab';
    /** The tab under the pointer, when it is over one. */
    overId?: string | undefined;
    /** Which half of the content, or of the tab, or the whole of it. */
    position: 'bottom' | 'center' | 'left' | 'right' | 'top';
};

type Aimed = { drop: Drop; source: GridLeaf; target: GridLeaf };

/**
 * Whether the dragged tab, put at that place among the others of the group, leaves an order that
 * is new and that stands: the pinned go first whatever is let go among them, so a place that
 * breaks that is one the line could not keep.
 */
function reorders({ drop, source, target }: Aimed, place: (rest: Tab[]) => number): boolean {
    const moved = source.tabs.find((tab) => tab.id === drop.from.panelId);
    const rest = target.tabs.filter((tab) => tab !== moved);
    const at = place(rest);

    if (moved === undefined || at < 0) {
        return false;
    }

    const next = rest.toSpliced(at, 0, moved);
    const changed =
        next.length !== target.tabs.length || next.some((tab, i) => tab !== target.tabs[i]);

    return changed && pinnedFirst(next).every((tab, i) => tab === next[i]);
}

/** A whole group moves to another one; a tab also splits its own, when something stays behind. */
function onContent({ drop, target }: Aimed): boolean {
    if (drop.from.groupId !== drop.groupId) {
        return true;
    }

    return drop.from.panelId !== null && drop.position !== 'center' && target.tabs.length > 1;
}

/** The rest of the strip takes what is dragged after its last tab. */
function atTheEnd(aimed: Aimed): boolean {
    const { drop } = aimed;

    if (drop.from.panelId === null) {
        return drop.from.groupId !== drop.groupId;
    }

    return reorders(aimed, (rest) => rest.length);
}

/**
 * A tab stands on the side of the tab it is let go on. A whole group is not offered there: the
 * view appends its tabs at the end, wherever the line was.
 */
function beside(aimed: Aimed): boolean {
    const { overId, position, from } = aimed.drop;

    if (from.panelId === null) {
        return false;
    }

    return reorders(aimed, (rest) => {
        const over = rest.findIndex((tab) => tab.id === overId);

        return over < 0 || position !== 'right' ? over : over + 1;
    });
}

const CHANGES: Record<Drop['kind'], (aimed: Aimed) => boolean> = {
    content: onContent,
    edge: () => false,
    header_space: atTheEnd,
    tab: beside,
};

/** Whether letting go there changes the window, and changes it the way the mark says. */
export function dropChanges(grid: GridNode, drop: Drop): boolean {
    const leaves = leavesOf(grid);
    const source = leaves.find((leaf) => leaf.id === drop.from.groupId);
    const target = leaves.find((leaf) => leaf.id === drop.groupId);

    if (source === undefined || target === undefined) {
        return false;
    }

    return CHANGES[drop.kind]({ drop, source, target });
}
