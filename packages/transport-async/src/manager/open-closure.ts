import {
    socketFailureReasonOf,
    type SocketFailureReason,
} from '../client/socket-failure-reason.js';
import type { SocketClosure } from './connection-manager-events.js';
import type { SocketTransport } from '../url/assert-socket-url.js';
import type { LiveConnection } from './live-connection.js';
import { SocketOpenCancelledError } from './socket-open-cancelled-error.js';
import { SocketOpenError } from './socket-open-error.js';

/** Whether the code a socket closed with says why: only the GraphQL protocols give theirs meaning. */
const CLOSE_CODE_TELLS_WHY: Record<SocketTransport, boolean> = {
    graphql: true,
    mqtt: false,
    socketio: false,
    sse: false,
    stomp: false,
    websocket: false,
};

/**
 * The close that ended a socket before it opened, as the refusal of the open carries it: a server
 * that turns down the `connection_init` closes with the code that says why. The other transports
 * give no meaning to a code, so it stays out.
 */
export function openClosureOf(
    transport: SocketTransport,
    closure: SocketClosure,
): SocketClosure | undefined {
    return CLOSE_CODE_TELLS_WHY[transport] ? closure : undefined;
}

/**
 * What a dial that threw turns its open down with: the refusal with its reason when it has one,
 * so the window words it like any other, and the error itself when it is no dial failure.
 */
export function dialRefusalOf(error: unknown): unknown {
    const reason = socketFailureReasonOf(error);

    if (reason === 'unknown') {
        return error;
    }

    return new SocketOpenError(reason, error);
}

/** The open still waiting for its socket, answered: the socket opened. */
export function settlePendingOpen(connection: Pick<LiveConnection, 'pendingOpen'>): void {
    connection.pendingOpen?.resolve();
    connection.pendingOpen = undefined;
}

/**
 * The open still waiting for its socket, turned down with the reason and the close that ended it.
 * A socket the person closed while it dialled is no failure of the socket: the open learns it
 * was cancelled, and nothing is said to have gone wrong.
 */
export function refusePendingOpen(
    connection: LiveConnection,
    reason: SocketFailureReason,
    closure: SocketClosure,
): void {
    if (connection.pendingOpen === undefined) {
        return;
    }

    if (connection.userClosed) {
        connection.pendingOpen.reject(
            new SocketOpenCancelledError(connection.request.connectionId),
        );
        connection.pendingOpen = undefined;

        return;
    }

    connection.pendingOpen.reject(
        new SocketOpenError(
            reason,
            connection.lastError,
            openClosureOf(connection.request.transport, closure),
        ),
    );
    connection.pendingOpen = undefined;
}
