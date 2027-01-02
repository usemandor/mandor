import type { Connection } from '@mandor/schema';

import { asyncBridge } from '../../../app/async-bridge.js';
import { connectionsStore } from '../connections-store.js';

import type { ConnectionRefused } from './create-connection.js';
import { connectionBeingMade } from './pending-connection-write.js';
import { reportFailure } from './report-failure.js';

import type { WorkspaceScope } from './workspace-scope.js';

/**
 * Persists a rename the store already applied optimistically. A refusal puts the previous name
 * back, over whatever else was written since, and tells the code on the timeline; the interface
 * translates the code, never the raw message.
 */
export async function renameConnection(
    scope: WorkspaceScope,
    connection: Connection,
    name: string,
    refused?: ConnectionRefused,
): Promise<void> {
    // Nothing is written over a connection before its file is there; refused, it left already.
    if ((await connectionBeingMade(scope, connection.id)) === false) {
        return;
    }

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

    reportFailure(connection.id, result.error);
    refused?.(result.error.code, name);
}
