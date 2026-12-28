import { formatResourceUri } from '@mandor/schema';

import { shellStore } from '../shell-store.js';

/** One changes tab per window, so its id is its kind. */
export const CHANGES_TAB_KIND = 'changes';

/**
 * Opens the changes page, or goes to the one that is open, on the history of the origin asked
 * for; with none asked, on the one the window works in.
 */
export function openChanges(originId?: string): void {
    const state = shellStore.getState();
    const resource = formatResourceUri({ scope: 'app', name: CHANGES_TAB_KIND });

    state.showChangesOf(originId ?? null);
    state.openTab(state.activeGroupId, {
        id: CHANGES_TAB_KIND,
        kind: CHANGES_TAB_KIND,
        resource,
    });
}
