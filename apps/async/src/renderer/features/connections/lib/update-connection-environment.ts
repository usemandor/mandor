import { envStore } from '@mandor/env';
import type { Connection } from '@mandor/schema';

import { asyncBridge } from '../../../app/async-bridge.js';
import { connectionsStore } from '../connections-store.js';

import { connectionEnvironmentId } from './connection-environment-id.js';
import { openSocket } from './open-socket.js';
import { settlePendingConnectionWrite } from './pending-connection-write.js';
import { toggleConnection } from './toggle-connection.js';
import type { WorkspaceScope } from './workspace-scope.js';

/** A socket on its way up is as good as one that is up: it was resolved with the old values too. */
function isLive(connectionId: string): boolean {
    const state = connectionsStore.getState().states[connectionId];

    return state === 'open' || state === 'connecting';
}

/**
 * Writes the environment a connection pins, or takes it away, and reopens its socket when it is up
 * and another environment rules it now: the URL and the headers of the handshake were resolved with
 * the one that just stopped ruling, so leaving the socket alone would keep working against exactly
 * what the user changed. Pinning the one that already ruled only saves.
 *
 * What was typed in the connection and still waits is written first: main answers with the record
 * of the file, which would otherwise put the old address back on screen and on the socket. When
 * that write is turned down nothing else happens, and what was typed stays where it was.
 */
export async function updateConnectionEnvironment(
    scope: WorkspaceScope,
    connection: Connection,
    environmentId: string | null,
): Promise<void> {
    if (!(await settlePendingConnectionWrite(connection.id))) {
        return;
    }

    const live = isLive(connection.id);
    const ruled = connectionEnvironmentId(envStore.getState(), scope.workspaceId, connection);
    const result = await asyncBridge.connection.update({
        ...scope,
        changes: { environmentId },
        connectionId: connection.id,
    });
    const store = connectionsStore.getState();

    if (!result.ok) {
        store.setConnectionError(connection.id, result.error.code);

        return;
    }

    store.upsertConnection(result.value);

    const rules = connectionEnvironmentId(envStore.getState(), scope.workspaceId, result.value);

    if (!live || rules === ruled) {
        return;
    }

    // The close asked for here is a close, not a fault: the manager tells them apart to decide
    // whether to reconnect on its own, and this one already has its reopening.
    await toggleConnection(result.value, true, scope);
    await openSocket(result.value, scope);
}
