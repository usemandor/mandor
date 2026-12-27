import { type Connection, type ConnectionDefaults, resolvedRetry } from '@mandor/schema';

import type { ConnectionsSlice } from '../connections.slice.js';

/** Whether the connection comes back by itself at all: reconnecting on, and some try to make. */
function comesBack(connection: Connection, defaults: ConnectionDefaults): boolean {
    const retry = resolvedRetry(connection, defaults);

    return retry.enabled && retry.attempts > 0;
}

/**
 * The connections that open again by themselves when the network returns: the ones main said ran
 * out of tries, still in the list, that come back by themselves at all, by their own policy or,
 * where it names nothing, by the app's. A connection that never lost its mark by being touched is
 * still the one the person left to the app.
 */
export function revivableConnections(
    state: Pick<ConnectionsSlice, 'connections' | 'revivable'>,
    defaults: ConnectionDefaults,
): Connection[] {
    return state.connections.filter(
        (connection) => state.revivable[connection.id] === true && comesBack(connection, defaults),
    );
}
