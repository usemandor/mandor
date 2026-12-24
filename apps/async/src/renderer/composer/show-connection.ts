import { selectGroupOfTab, shellStore } from '@mandor/shell';

/**
 * Brings the tab of a connection to the front of the window, with its group focused. Says
 * whether the connection has a tab at all.
 */
export function showConnection(connectionId: string): boolean {
    const shell = shellStore.getState();
    const group = selectGroupOfTab(shell, connectionId);

    if (group === null) {
        return false;
    }

    shell.setActiveTab(group, connectionId);
    shell.focusGroup(group);

    return true;
}
