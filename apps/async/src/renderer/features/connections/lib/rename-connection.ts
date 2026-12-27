import type { Connection } from '@mandor/schema';

import { asyncBridge } from '../../../app/async-bridge.js';
import { connectionsStore } from '../connections-store.js';

import type { WorkspaceScope } from './workspace-scope.js';

/**
 * Persists a rename the store already applied optimistically. A refusal puts the previous name
 * back, over whatever else was written since, and lands the code on the connection; the interface
 * translates the code, never the raw message.
 */
export async function renameConnection(
    scope: WorkspaceScope,
    connection: Connection,
    name: string,
): Promise<void> {
    const result = await asyncBridge.connection.update({
        ...scope,
        changes: { name },
        connectionId: connection.id,
    });

    if (result.ok) {
        return;
    }

    const store = connectionsStore.getState();

    const now = store.connections.find(({ id }) => id === connection.id);

    if (now?.name === name) {
        store.upsertConnection({ ...now, name: connection.name });
    }

    store.setConnectionError(connection.id, result.error.code);
}
