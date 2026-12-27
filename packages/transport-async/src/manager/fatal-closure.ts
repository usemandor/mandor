import { isFatalGraphqlClose } from '../graphql/graphql-fatal-close.js';
import type { SocketClosure } from './connection-manager-events.js';
import type { SocketTransport } from '../url/assert-socket-url.js';

/** Whether a close ends the tries, by what the protocol of the transport says: the rest has no such code. */
const FATAL_CLOSE: Record<SocketTransport, (code: number) => boolean> = {
    graphql: isFatalGraphqlClose,
    socketio: neverFatal,
    websocket: neverFatal,
};

function neverFatal(): boolean {
    return false;
}

/** Whether the close of a connection of this transport is one a retry cannot mend. */
export function isFatalClosure(transport: SocketTransport, closure: SocketClosure): boolean {
    return FATAL_CLOSE[transport](closure.code);
}
