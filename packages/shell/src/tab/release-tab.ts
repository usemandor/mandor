import { leavesOf, type GridNode } from '@mandor/ipc';

import { groupOfTab, leafOf } from '../grid/grid-leaf.js';
import { previewTabOf } from '../grid/leaf-preview.js';
import { forgetTitle } from './known-titles.js';
import { tabKind } from './tab-kind-registry.js';
import type { Tab } from './tab.js';

const NONE: ReadonlySet<string> = new Set();

/**
 * Tells the kind that one of its tabs is about to leave the window, and to let go of the resource
 * too when no other tab keeps it. It runs before the tree is rewritten, because that is the last
 * moment the tab is still there to be asked what kind it is; `gone` names the tabs that leave
 * with it and were told already, so that they no longer count as keeping anything.
 */
export function releaseTab(grid: GridNode, tabId: string, gone: ReadonlySet<string> = NONE): void {
    const tab = groupOfTab(grid, tabId)?.tabs.find((each) => each.id === tabId);

    if (tab === undefined) {
        return;
    }

    const kind = tabKind(tab.kind);

    kind?.closed?.(tabId);

    if (!stillOpenElsewhere(grid, tab, gone)) {
        kind?.release?.(tabId, tab.resource);
        forgetTitle(tab);
    }
}

/**
 * Opening a tab only to look at it replaces the one the group was looking at before, and that
 * one leaves the window the way a closed tab does. A tab already open is only shown, and
 * replaces nothing.
 */
export function releaseReplacedPreview(grid: GridNode, groupId: string, tab: Tab): void {
    if (groupOfTab(grid, tab.id) !== undefined) {
        return;
    }

    const replaced = leafOf(grid, groupId);
    const preview = replaced === undefined ? undefined : previewTabOf(replaced);

    if (preview === undefined) {
        return;
    }

    // The tab that takes its place keeps the resource: only what was the old tab's own goes.
    if (preview.resource === tab.resource) {
        tabKind(preview.kind)?.closed?.(preview.id);

        return;
    }

    releaseTab(grid, preview.id);
}

/** Two views of one thing hold it once: the first to close cannot take it from the second. */
function stillOpenElsewhere(grid: GridNode, tab: Tab, gone: ReadonlySet<string>): boolean {
    return leavesOf(grid).some((leaf) =>
        leaf.tabs.some(
            (each) => each.id !== tab.id && !gone.has(each.id) && each.resource === tab.resource,
        ),
    );
}
