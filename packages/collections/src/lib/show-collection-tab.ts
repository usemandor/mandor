import { shellStore, tabShowing } from '@mandor/shell';

type ShownTab = { id: string; kind: string; resource: string };

/**
 * Opens the tab of a thing of a collection, or brings forward the one it has. Asking for it beside
 * only means anything when there is no tab yet.
 */
export function showCollectionTab(
    tab: ShownTab,
    { aside, preview = false }: { aside: boolean; preview?: boolean },
): void {
    const shell = shellStore.getState();

    if (aside && tabShowing(shell.grid, tab.resource, tab.kind) === null) {
        shell.openTabAside(tab);

        return;
    }

    shell.openTab(shell.activeGroupId, tab, { preview });
}
