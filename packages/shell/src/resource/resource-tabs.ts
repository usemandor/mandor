import { leavesOf, type GridNode } from '@mandor/ipc';

import { shellStore } from '../shell-store.js';
import { takenTabIds } from '../workspace/parked-layouts.js';

/** A tab of the grid, and the group it is sitting in. */
export type TabAt = { groupId: string; tabId: string };

/** How a resource is asked to be shown: beside, or only looked at. */
export type OpenResourceTab = {
    kind: string;
    resource: string;
    /** Puts it in the group beside the active one. */
    aside?: boolean;
    /** Only looks at it, in the tab the group keeps for a look. */
    preview?: boolean;
};

/** Where a resource is already open as a tab of one kind, or `null`. */
export function tabShowing(grid: GridNode, resource: string, kind: string): TabAt | null {
    for (const leaf of leavesOf(grid)) {
        const found = leaf.tabs.find((tab) => tab.kind === kind && tab.resource === resource);

        if (found !== undefined) {
            return { groupId: leaf.id, tabId: found.id };
        }
    }

    return null;
}

/** Brings a tab that is already open forward, and its group takes the focus along. */
export function showTab(at: TabAt): void {
    const shell = shellStore.getState();

    shell.setActiveTab(at.groupId, at.tabId);
    shell.focusGroup(at.groupId);
}

/**
 * The lowest free `prefix-N`: ids outlive the window in the session file, so a long afternoon of
 * opening and closing does not run them away.
 */
export function freeTabId(taken: ReadonlySet<string>, prefix: string): string {
    let index = 1;

    while (taken.has(`${prefix}-${String(index)}`)) {
        index += 1;
    }

    return `${prefix}-${String(index)}`;
}

/** Closes every tab showing that resource: it was taken back, as if it had never been asked for. */
export function closeTabsOf(resource: string): void {
    const tabs = leavesOf(shellStore.getState().grid).flatMap((leaf) =>
        leaf.tabs
            .filter((tab) => tab.resource === resource)
            .map((tab) => ({ group: leaf.id, tab: tab.id })),
    );

    for (const { group, tab } of tabs) {
        shellStore.getState().closeTab(group, tab);
    }
}

/**
 * Shows a resource in the centre. It is one tab of its kind: asked for again, the tab it has
 * comes forward wherever it sits. Asking to keep one that is only being looked at keeps its tab.
 */
export function openResourceTab({
    kind,
    resource,
    aside = false,
    preview = false,
}: OpenResourceTab): void {
    const shell = shellStore.getState();
    const open = tabShowing(shell.grid, resource, kind);

    if (open !== null) {
        showTab(open);

        if (!preview) {
            shell.keepTab(open.tabId);
        }

        return;
    }

    const tab = { id: freeTabId(takenTabIds(shell), kind), kind, resource };

    if (aside) {
        shell.openTabAside(tab);

        return;
    }

    shell.openTab(shell.activeGroupId, tab, { preview });
}
