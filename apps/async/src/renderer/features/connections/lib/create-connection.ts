import type { ErrorCode } from '@mandor/ipc';
import type { Connection } from '@mandor/schema';
import { otherWorkspaceIsOpen } from '@mandor/shell';

import { asyncBridge } from '../../../app/async-bridge.js';
import { connectionsStore } from '../connections-store.js';

import { writeConnectionAhead } from './connection-list.js';
import { closeConnection } from './open-connection.js';
import { forgetConnectionWrites, writeAfterMaking } from './pending-connection-write.js';
import type { WorkspaceScope } from './workspace-scope.js';

/** `typed` is a name written over the one it was born with, so it is not lost with the row. */
export type ConnectionRefused = (code: ErrorCode, typed?: string) => void;

/**
 * Puts a connection on the list at once, under the id the window drew, and has main write it.
 * Refused, it leaves again, its tab with it. Answers whether it was written.
 */
export function createConnection(
    scope: WorkspaceScope,
    connection: Connection,
    refused: ConnectionRefused,
): Promise<boolean> {
    const { id, name, transport, url, headers } = connection;
    const request = { ...scope, id, name, transport, url };
    const made = writeConnectionAhead(scope, {
        change: {
            workspaceId: scope.workspaceId,
            id,
            kind: 'born',
            apply: () => {
                connectionsStore.getState().upsertConnection(connection);
            },
            undo: (code) => {
                const now = connectionsStore.getState().connections.find((each) => each.id === id);

                forgetConnectionWrites(scope, id);

                if (!otherWorkspaceIsOpen(scope.workspaceId)) {
                    closeConnection(id);
                    connectionsStore.getState().removeConnection(id);
                }

                refused(code, now?.name === name ? undefined : now?.name);
            },
        },
        write: () =>
            asyncBridge.connection.create(headers.length === 0 ? request : { ...request, headers }),
    });

    writeAfterMaking(scope, id, made);

    return made;
}
