import { clientStatePush } from './client-state-push.js';
import { closedBecause } from './closed-because.js';
import type { ConnectionStatePush, SocketClosure } from './connection-manager-events.js';
import { endReasonOf } from './end-reason.js';
import { giveUpOperations } from './operations.js';
import { redial, type LiveConnection, type LiveConnectionHandlers } from './live-connection.js';
import { retryStatePush } from './reconnect-policy.js';
import { attemptDial } from './renewal.js';
import { releaseConnection } from './retire-connection.js';
import { retryAfter } from './retry-after.js';

/** What the close of an attempt that never had a socket reads as. */
const NO_CLOSURE: SocketClosure = { code: 0, reason: '' };

/** What the attempts of a manager act on: its books, and the ears of who listens to it. */
export type AttemptPorts = {
    connections: Map<string, LiveConnection>;
    closing: Map<string, LiveConnection>;
    handlers: LiveConnectionHandlers;
    onState: (push: ConnectionStatePush) => void;
};

/**
 * Says how an attempt ended and arms the next one, or lets the connection go. A retry push says
 * why the attempt before it ended, unless that attempt was a live socket dropping. Attempts go
 * back to zero only after a socket that stayed open a while, so a server that keeps hanging up
 * at once runs out of them. An attempt that failed before it had a socket has no close to tell.
 */
export function afterAttempt(
    ports: AttemptPorts,
    connection: LiveConnection,
    { dropped, closure }: { dropped: boolean; closure?: SocketClosure },
): void {
    const reason = endReasonOf(connection.lastError, closure ?? NO_CLOSURE);
    const { outcome, gaveUp, farewell } = retryAfter(connection, closure ?? NO_CLOSURE, () => {
        dialAgain(ports, connection);
    });
    const push = retryStatePush(connection.request.connectionId, connection, outcome);
    const closed = closure === undefined ? {} : { closure };

    // Heard before the state that ends the connection: the window reads them as one thing.
    if (outcome !== 'scheduled') {
        giveUpOperations(connection);
        connection.batcher.flush();
    }

    if (push !== undefined) {
        ports.onState({
            ...push,
            ...closed,
            ...closedBecause(dropped, reason, connection.lastError),
            ...gaveUp,
        });
    }

    // No retry follows to say why: the server asked, on a return, to be left alone.
    if (farewell) {
        ports.onState({ ...clientStatePush(connection, 'closed'), ...closed, reason });
    }

    if (outcome !== 'scheduled') {
        releaseConnection(ports.connections, ports.closing, connection);
    }
}

/** The attempt that is due: a renewal that fails, or a dial that throws, is a try like any. */
export function dialAgain(ports: AttemptPorts, connection: LiveConnection): void {
    function fail(error: unknown): void {
        connection.lastError = error;
        afterAttempt(ports, connection, { dropped: false });
    }

    attemptDial(connection, {
        dial: () => {
            try {
                redial(connection, ports.handlers);
            } catch (error) {
                fail(error);
            }
        },
        fail,
    });
}
