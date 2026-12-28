import { leavesOf } from '@mandor/ipc';
import { shellStore } from '@mandor/shell';

/** Closes every tab showing that doc: it was taken back, as if it had never been asked for. */
export function closeDocTabs(resource: string): void {
    const tabs = leavesOf(shellStore.getState().grid).flatMap((leaf) =>
        leaf.tabs
            .filter((tab) => tab.resource === resource)
            .map((tab) => ({ group: leaf.id, tab: tab.id })),
    );

    for (const { group, tab } of tabs) {
        shellStore.getState().closeTab(group, tab);
    }
}
