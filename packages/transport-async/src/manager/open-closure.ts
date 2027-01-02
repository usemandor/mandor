import { GrpcUrlError, MetadataError } from '@mandor/grpc';

import type { SocketFailureReason } from '../client/socket-failure-reason.js';
import type { SocketClosure } from './connection-manager-events.js';
import type { SocketTransport } from '../url/assert-socket-url.js';
import type { LiveConnection } from './live-connection.js';
import { SocketOpenCancelledError } from './socket-open-cancelled-error.js';
import { SocketOpenError } from './socket-open-error.js';

/** Whether the code a socket closed with says why: only the GraphQL protocols give theirs meaning. */
const CLOSE_CODE_TELLS_WHY: Record<SocketTransport, boolean> = {
    graphql: true,
    grpc: false,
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

/** The open still waiting for its socket, answered: the socket opened. */
export function settlePendingOpen(connection: Pick<LiveConnection, 'pendingOpen'>): void {
    connection.pendingOpen?.resolve();
    connection.pendingOpen = undefined;
}

/** The open still waiting for a socket that is let go on purpose: cancelled, never left waiting. */
export function cancelPendingOpen(
    connection: Pick<LiveConnection, 'pendingOpen' | 'request'>,
): void {
    connection.pendingOpen?.reject(new SocketOpenCancelledError(connection.request.connectionId));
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
        cancelPendingOpen(connection);

        return;
    }

    connection.pendingOpen.reject(refusalOf(connection, reason, closure));
    connection.pendingOpen = undefined;
}

/** What gRPC cannot dial with, a header or an address, is no failure of the socket: it is named. */
function refusalOf(
    { lastError, request }: LiveConnection,
    reason: SocketFailureReason,
    closure: SocketClosure,
): Error {
    return lastError instanceof MetadataError || lastError instanceof GrpcUrlError
        ? lastError
        : new SocketOpenError(reason, lastError, openClosureOf(request.transport, closure));
}
