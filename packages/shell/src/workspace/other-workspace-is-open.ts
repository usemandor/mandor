import { shellStore } from '../shell-store.js';

/**
 * Whether the window moved to a workspace other than this one: what a read or a write of this one
 * brings back no longer has a place on screen.
 */
export function otherWorkspaceIsOpen(workspaceId: string): boolean {
    const open = shellStore.getState().activeWorkspaceId;

    return open !== null && open !== workspaceId;
}
