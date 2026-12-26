import { selectGroupOfTab, shellStore } from '@mandor/shell';

/** Brings a tab to the front of the window, with its group focused. Says whether it is open. */
export function showTab(tabId: string): boolean {
    const shell = shellStore.getState();
    const group = selectGroupOfTab(shell, tabId);

    if (group === null) {
        return false;
    }

    shell.setActiveTab(group, tabId);
    shell.focusGroup(group);

    return true;
}
