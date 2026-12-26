import { connectionsStore } from '../connections-store.js';

import { loadConnections } from './load-connections.js';
import { settlePendingConnectionWrites } from './pending-connection-write.js';
import type { WorkspaceScope } from './workspace-scope.js';

/**
 * Reads the connections again because their files changed on disk without the window. What was
 * typed goes to main first, and what is typed while the files are being read stands, so the read
 * never erases either. Whatever is live stays as it is.
 */
export async function reloadConnections(scope: WorkspaceScope): Promise<void> {
    const shown = connectionsStore.getState().connections;

    await settlePendingConnectionWrites();
    await loadConnections(scope, shown);
}
