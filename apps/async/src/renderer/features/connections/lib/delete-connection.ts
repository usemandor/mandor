import type { ErrorCode } from '@mandor/ipc';
import type { Connection } from '@mandor/schema';
import { otherWorkspaceIsOpen, selectGroupOfTab, shellStore } from '@mandor/shell';

import { asyncBridge } from '../../../app/async-bridge.js';
import { connectionsStore } from '../connections-store.js';

import { writeConnectionAhead } from './connection-list.js';
import { closeConnection, openConnection } from './open-connection.js';
import { forgetConnectionWrites, holdConnectionWrites } from './pending-connection-write.js';
import { reportFailure } from './report-failure.js';
import type { WorkspaceScope } from './workspace-scope.js';

function bringBack(scope: WorkspaceScope, connection: Connection, opened: boolean): void {
    if (otherWorkspaceIsOpen(scope.workspaceId)) {
        return;
    }

    connectionsStore.getState().upsertConnection(connection);

    if (opened) {
        openConnection(connection, scope);
    }
}

/**
 * Takes a connection off the list and closes its tab at once; main deletes the file behind it.
 * What is live of it is let go once main has, so a refusal brings all of it back.
 *
 * What was still to be written goes with it too, or main would answer that the connection does not
 * exist. A refused deletion takes it back.
 */
export async function deleteConnection(
    scope: WorkspaceScope,
    connectionId: string,
    refused?: (code: ErrorCode) => void,
): Promise<boolean> {
    const listed = connectionsStore.getState().connections;
    const connection = listed.find((each) => each.id === connectionId);

    if (connection === undefined) {
        return false;
    }

    const takeBack = holdConnectionWrites(scope, connectionId);
    const opened = selectGroupOfTab(shellStore.getState(), connectionId) !== null;

    return writeConnectionAhead(scope, {
        change: {
            workspaceId: scope.workspaceId,
            id: connectionId,
            kind: 'gone',
            apply: () => {
                closeConnection(connectionId);
                connectionsStore.getState().hideConnection(connectionId);
            },
            undo: (code) => {
                takeBack();
                bringBack(scope, connection, opened);
                reportFailure(connectionId, { code });
                refused?.(code);
            },
        },
        write: () => asyncBridge.connection.delete({ ...scope, connectionId }),
        written: () => {
            // Typed while the deletion was out: there is nothing left to write it to.
            forgetConnectionWrites(scope, connectionId);
            connectionsStore.getState().removeConnection(connectionId);
        },
    });
}
