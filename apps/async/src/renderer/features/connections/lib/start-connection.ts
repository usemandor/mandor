import type { ErrorCode } from '@mandor/ipc';
import { freeName, type Connection, type ConnectionTransport } from '@mandor/schema';
import { otherWorkspaceIsOpen } from '@mandor/shell';

import { connectionsStore } from '../connections-store.js';

import { openConnection } from './open-connection.js';
import { createConnection } from './create-connection.js';
import type { WorkspaceScope } from './workspace-scope.js';

/** A connection starts pointing nowhere: its address bar is empty until the person writes one. */
const STARTING_URL = '';

type StartConnectionOptions = {
    /** The word a connection is born with, in the language of the window: «New connection». */
    name: string;
    notify: (code: ErrorCode) => void;
    scope: WorkspaceScope | null;
    /** The transport the connection speaks, chosen from the list of the add. */
    transport: ConnectionTransport;
};

/**
 * The add action of the connections: the connection exists from the first click, under the word
 * it is born with — numbered when another connection wears it — and opens its tab, where the work
 * goes on; its name changes later from the row. Everything else it needs — the url, the
 * headers — is edited in the tab it opened, and the transport from its bar. Answers the connection,
 * or nothing when it was not made.
 */
export async function startConnection({
    name,
    notify,
    scope,
    transport,
}: StartConnectionOptions): Promise<Connection | null> {
    if (scope === null) {
        return null;
    }

    const result = await createConnection(scope, {
        name: freeName(
            name,
            connectionsStore.getState().connections.map((connection) => connection.name),
        ),
        transport,
        url: STARTING_URL,
    });

    if (!result.ok) {
        notify(result.error.code);

        return null;
    }

    if (!otherWorkspaceIsOpen(scope.workspaceId)) {
        openConnection(result.value, scope);
    }

    return result.value;
}
