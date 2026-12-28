import { formatResourceUri } from '@mandor/schema';

import { shellStore } from '../shell-store.js';

/** One conflicts tab per window, so its id is its kind. */
export const CONFLICTS_TAB_KIND = 'conflicts';

/**
 * Opens the conflicts page, or goes to the one that is open, on the file asked for; with none
 * asked, the page stays on the file it was showing. It belongs to the window: what it lists is
 * whatever the open origin holds.
 */
export function openConflicts(id?: string): void {
    const state = shellStore.getState();
    const resource = formatResourceUri({ scope: 'app', name: CONFLICTS_TAB_KIND });

    if (id !== undefined) {
        state.showConflict(id);
    }

    state.openTab(state.activeGroupId, {
        id: CONFLICTS_TAB_KIND,
        kind: CONFLICTS_TAB_KIND,
        resource,
    });
}
