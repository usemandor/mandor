import type { AsyncClient } from '../client/async-client.js';
import { cancelRetry } from './reconnect-policy.js';

/** What a check reads of a connection: its client, and whether an attempt waits its turn. */
type CheckedConnection = {
    client: Pick<AsyncClient, 'check' | 'state'>;
    reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    renewing?: AbortController | undefined;
};

/**
 * What the return of the machine or of the network asks of one connection: the one waiting its
 * turn makes its attempt now, the same one and no other, and the open one is asked whether it is
 * still there. One renewing its request is already at its attempt.
 */
export function checkConnection<C extends CheckedConnection>(
    connection: C,
    dial: (connection: C) => void,
): void {
    if (connection.reconnectTimer !== undefined) {
        cancelRetry(connection);
        dial(connection);

        return;
    }

    if (connection.client.state === 'open') {
        connection.client.check?.();
    }
}
