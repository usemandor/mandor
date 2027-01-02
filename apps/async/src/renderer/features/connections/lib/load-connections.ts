import type { Result } from '@mandor/ipc';
import type { Connection } from '@mandor/schema';
import { createLatestWorkspaceRead } from '@mandor/shell';

import { asyncBridge } from '../../../app/async-bridge.js';
import { connectionsStore } from '../connections-store.js';

import { forgetConnectionWrites, owedConnectionChanges } from './pending-connection-write.js';
import { releaseDeleted, releaseNamesakes } from './release-connection.js';
import type { WorkspaceScope } from './workspace-scope.js';

/** The list on screen is the one of the open workspace, as it was asked for last. */
const ask = createLatestWorkspaceRead();

/** The ids of one workspace main is still making or deleting. */
function onTheirWay(workspaceId: string, kind: 'born' | 'gone'): Set<string> {
    const { pending } = connectionsStore.getState();
    const mine = pending.filter((each) => each.workspaceId === workspaceId && each.kind === kind);

    return new Set(mine.map(({ id }) => id));
}

/**
 * Loads the connections of an opened workspace, replacing the list of the previous one. `shown` is
 * what the window held when the list was asked for: what was written, created or removed since is
 * newer than the answer, and stays as the window has it.
 */
export async function loadConnections(
    scope: WorkspaceScope,
    shown: readonly Connection[] = connectionsStore.getState().connections,
): Promise<Result<Connection[]>> {
    const latest = ask(scope.workspaceId);
    const result = await asyncBridge.connection.list(scope);

    if (result.ok && latest()) {
        releaseNamesakes(scope.workspaceId, result.value);
        showNewer(scope, result.value, shown);
    }

    return result;
}

function showNewer(
    scope: WorkspaceScope,
    listed: readonly Connection[],
    shown: readonly Connection[],
): void {
    const store = connectionsStore.getState();
    const held = store.connections;
    const coming = onTheirWay(scope.workspaceId, 'born');
    const going = onTheirWay(scope.workspaceId, 'gone');
    const read = listed.filter((each) => !going.has(each.id));
    const born = held.filter(
        (now) => !holds(read, now) && (!holds(shown, now) || coming.has(now.id)),
    );
    const kept = read.filter((each) => !holds(shown, each) || holds(held, each));

    for (const gone of shown.filter((each) => !holds(read, each) && !holds(born, each))) {
        forgetConnectionWrites(scope, gone.id);

        // One this window is deleting is let go once main has, so a refusal brings it back live.
        if (!going.has(gone.id)) {
            releaseDeleted(gone.id);
        }
    }

    store.setConnections(kept.map((each) => owedOver(scope, newerOf(each, shown, held))));

    for (const connection of born) {
        store.upsertConnection(connection);
    }
}

function holds(list: readonly Connection[], { id }: Connection): boolean {
    return list.some((each) => each.id === id);
}

function newerOf(
    read: Connection,
    shown: readonly Connection[],
    held: readonly Connection[],
): Connection {
    const now = held.find(({ id }) => id === read.id);

    return now === undefined || shown.includes(now) ? read : now;
}

/** What the file has not taken yet was typed all the same: the read does not undo it. */
function owedOver(scope: WorkspaceScope, connection: Connection): Connection {
    const owed = owedConnectionChanges(scope, connection.id);

    return Object.keys(owed).length === 0 ? connection : { ...connection, ...owed };
}
