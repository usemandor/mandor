import { leavesOf, type GridNode } from '@mandor/ipc';
import { parseResourceUri } from '@mandor/schema';

import { tabClosed, tabOpened, type Layout } from '../grid/grid-changes.js';
import { groupOfTab, leafOf, mapLeaf } from '../grid/grid-leaf.js';
import { withActiveTab } from '../grid/leaf-tabs.js';
import type { ShellData } from '../shell-data.js';
import type { ClosedTab } from '../tab/closed-tabs.js';
import type { Tab } from '../tab/tab.js';
import { recencyOf } from '../tab/tab-recency.js';
import { initialLayout } from '../ui.slice.js';
import type { Parked, ParkedLayout } from './parked-layouts.js';

/**
 * The window once it works in `next`: the arrangement of the workspace it leaves is set aside and
 * the one kept for `next` takes its place. Nothing closes, so no kind of tab is told anything.
 *
 * Only what is of the workspace being left is set aside, open or closed: a page of the app,
 * settings, or a tab of another workspace stays with the window and goes along. A window that had
 * no workspace and enters one that kept nothing hands it what it shows.
 */
export function switchedTo(state: ShellData, next: string | null): Partial<ShellData> {
    const previous = state.activeWorkspaceId;
    const kept = next === null ? undefined : state.parked[next];
    const others = without(state.parked, next);
    const travels = (tab: Tab): boolean => previous === null || !isOf(tab, previous);

    if (previous === null && kept === undefined) {
        return { activeWorkspaceId: next, ...atRest(state.grid) };
    }

    const carried = leavesOf(state.grid)
        .flatMap((leaf) => leaf.tabs)
        .filter(travels);
    const closed = state.closedTabs.filter(({ tab }) => travels(tab));
    const entering = kept ?? { ...initialLayout(), closedTabs: [] };
    const layout = joined(entering, carried, frontOf(state));

    return {
        activeWorkspaceId: next,
        parked:
            previous === null
                ? others
                : { ...others, [previous]: setAside(state, carried, closed) },
        ...layout,
        closedTabs: [...closed, ...entering.closedTabs],
        ...atRest(layout.grid),
    };
}

function isOf(tab: Tab, workspaceId: string): boolean {
    const parts = parseResourceUri(tab.resource);

    return parts.scope === 'workspace' && parts.workspace === workspaceId;
}

function without(parked: Parked, workspaceId: string | null): Parked {
    return Object.fromEntries(Object.entries(parked).filter(([id]) => id !== workspaceId));
}

/** What stays behind: the arrangement without what goes along, and what was closed of it. */
function setAside(
    state: ShellData,
    carried: readonly Tab[],
    closed: readonly ClosedTab[],
): ParkedLayout {
    const { activeGroupId, closedTabs, grid, resources } = state;
    const left = carried.reduce<Layout>(
        (at, tab) => tabClosed(at, groupOfTab(at.grid, tab.id)?.id ?? at.activeGroupId, tab.id),
        { activeGroupId, grid, resources },
    );

    return { ...left, closedTabs: closedTabs.filter((each) => !closed.includes(each)) };
}

/**
 * The carried tabs join the focused group of the arrangement coming in. In front stays the one
 * that was in front, when it is one of them; otherwise the one the group had there.
 */
function joined(entering: Layout, carried: readonly Tab[], front: string | null): Layout {
    const { activeGroupId, grid, resources } = entering;
    const had = leafOf(grid, activeGroupId)?.activeTab ?? null;
    const added = carried.filter((tab) => groupOfTab(grid, tab.id) === undefined);
    const layout = added.reduce<Layout>((at, tab) => tabOpened(at, at.activeGroupId, tab), {
        activeGroupId,
        grid,
        resources,
    });
    const shown = carried.some((tab) => tab.id === front) ? front : had;

    return {
        ...layout,
        grid: mapLeaf(layout.grid, layout.activeGroupId, (leaf) => withActiveTab(leaf, shown)),
    };
}

function frontOf({ activeGroupId, grid }: Layout): string | null {
    return leafOf(grid, activeGroupId)?.activeTab ?? null;
}

/** What only lasts while somebody is at it starts anew with the other arrangement. */
function atRest(grid: GridNode): Partial<ShellData> {
    return {
        listingGroupId: null,
        maximizedGroupId: null,
        openedTabId: null,
        recentTabs: recencyOf({}, grid),
        recentWalk: null,
        revealing: null,
    };
}
