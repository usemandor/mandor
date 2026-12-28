import {
    createConnection as buildConnection,
    freeName,
    newId,
    type Connection,
    type ConnectionTransport,
} from '@mandor/schema';

import { connectionsStore } from '../connections-store.js';

import { openConnection } from './open-connection.js';
import { createConnection, type ConnectionRefused } from './create-connection.js';
import type { WorkspaceScope } from './workspace-scope.js';

/** A connection starts pointing nowhere: its address bar is empty until the person writes one. */
const STARTING_URL = '';

type StartConnectionOptions = {
    /** The word a connection is born with, in the language of the window: «New connection». */
    name: string;
    notify: ConnectionRefused;
    scope: WorkspaceScope | null;
    /** The transport the connection speaks, chosen from the list of the add. */
    transport: ConnectionTransport;
};

/**
 * The add action of the connections: the connection is on the list and in its tab from the click,
 * under the word it is born with — numbered when another connection wears it — and main writes it
 * behind; its name changes later from the row. Everything else it needs — the url, the headers —
 * is edited in the tab it opened, and the transport from its bar. Every click makes one. Answers
 * the connection, or nothing when it was not made.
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

    const listed = connectionsStore.getState().connections.map((each) => each.name);
    const connection = buildConnection({
        id: newId(),
        name: freeName(name, listed),
        transport,
        url: STARTING_URL,
    });
    const made = createConnection(scope, connection, notify);

    openConnection(connection, scope);

    return (await made) ? connection : null;
}
