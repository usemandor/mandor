import { envStore } from '@mandor/env';
import type { Connection } from '@mandor/schema';

import { asyncBridge } from '../../../app/async-bridge.js';
import { connectionsStore } from '../connections-store.js';

import { connectionEnvironmentId } from './connection-environment-id.js';
import { isLive } from './live-state.js';
import { openSocket } from './open-socket.js';
import { reportFailure } from './report-failure.js';
import { owedConnectionChanges, settlePendingConnectionWrite } from './pending-connection-write.js';
import { toggleConnection } from './toggle-connection.js';
import type { WorkspaceScope } from './workspace-scope.js';

/**
 * Writes the environment a connection pins, or takes it away, and reopens its socket when it is up,
 * on its way or waiting to try again, and another environment rules it now: the URL and the
 * headers of the handshake were resolved with the one that just stopped ruling, so leaving the
 * socket alone would keep working against exactly what the user changed. Pinning the one that
 * already ruled only saves.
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
    if (!(await settlePendingConnectionWrite(scope, connection.id))) {
        return;
    }

    const state = connectionsStore.getState().states[connection.id];
    const live = state !== undefined && isLive(state);
    const ruled = connectionEnvironmentId(envStore.getState(), scope.workspaceId, connection);
    const result = await asyncBridge.connection.update({
        ...scope,
        changes: { environmentId },
        connectionId: connection.id,
    });
    const store = connectionsStore.getState();

    if (!result.ok) {
        reportFailure(connection.id, result.error);

        return;
    }

    // What main turned down is still on screen: the record of the file does not have it.
    const saved = { ...result.value, ...owedConnectionChanges(scope, connection.id) };

    store.upsertConnection(saved);

    const rules = connectionEnvironmentId(envStore.getState(), scope.workspaceId, saved);

    if (!live || rules === ruled) {
        return;
    }

    // The close asked for here is a close, not a fault: the manager tells them apart to decide
    // whether to reconnect on its own, and this one already has its reopening.
    await toggleConnection(saved, true, scope);
    await openSocket(saved, scope);
}
