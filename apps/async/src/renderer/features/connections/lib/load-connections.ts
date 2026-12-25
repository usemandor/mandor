import type { Result } from '@mandor/ipc';
import type { Connection } from '@mandor/schema';
import { createLatestRead } from '@mandor/shell';

import { asyncBridge } from '../../../app/async-bridge.js';
import { connectionsStore } from '../connections-store.js';

import type { WorkspaceScope } from './workspace-scope.js';

/** The list on screen is the one of the workspace asked for last. */
const ask = createLatestRead();

/**
 * Loads the connections of an opened workspace, replacing the list of the previous one. `shown` is
 * what the window held when the list was asked for: a connection written on since keeps what was
 * written, which the answer may not have.
 */
export async function loadConnections(
    scope: WorkspaceScope,
    shown: readonly Connection[] = connectionsStore.getState().connections,
): Promise<Result<Connection[]>> {
    const latest = ask();
    const result = await asyncBridge.connection.list(scope);

    if (result.ok && latest()) {
        const held = connectionsStore.getState().connections;

        connectionsStore
            .getState()
            .setConnections(result.value.map((read) => newerOf(read, shown, held)));
    }

    return result;
}

function newerOf(
    read: Connection,
    shown: readonly Connection[],
    held: readonly Connection[],
): Connection {
    const now = held.find(({ id }) => id === read.id);

    return now === undefined || shown.includes(now) ? read : now;
}
