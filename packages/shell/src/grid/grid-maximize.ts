import { leavesOf, type GridNode } from '@mandor/ipc';

import { leafOf } from './grid-leaf.js';

/**
 * The tree as it is drawn while one group is shown on its own: that group, and nothing else.
 *
 * The tree itself is left alone, so putting the window back is drawing it again. Nothing about
 * the arrangement is lost meanwhile, because nothing about it was touched.
 */
export function maximizedGrid(grid: GridNode, groupId: string | null): GridNode {
    if (groupId === null) {
        return grid;
    }

    return leafOf(grid, groupId) ?? grid;
}

/**
 * The group that stays maximised once the window changed. It does while the focus is on it and no
 * group appeared: whatever takes the person to another group, or makes one, has to be seen.
 */
export function stillMaximized(
    before: GridNode,
    layout: { activeGroupId: string; grid: GridNode },
    groupId: string | null,
): string | null {
    const had = new Set(leavesOf(before).map((leaf) => leaf.id));
    const now = leavesOf(layout.grid).map((leaf) => leaf.id);
    const seen = layout.activeGroupId === groupId && now.every((id) => had.has(id));

    if (groupId === null || !seen || !now.includes(groupId)) {
        return null;
    }

    return groupId;
}
