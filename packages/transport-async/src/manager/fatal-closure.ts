import { isFatalGraphqlClose } from '../graphql/graphql-fatal-close.js';
import { isFatalStompClose } from '../stomp/stomp-fatal-close.js';
import type { SocketClosure } from './connection-manager-events.js';
import type { SocketTransport } from '../url/assert-socket-url.js';
import { isFatalMqttClose } from '../mqtt/mqtt-fatal-close.js';

/** Whether a close ends the tries, by what the protocol of the transport says: the rest has no such code. */
const FATAL_CLOSE: Record<SocketTransport, (code: number) => boolean> = {
    graphql: isFatalGraphqlClose,
    mqtt: isFatalMqttClose,
    socketio: neverFatal,
    sse: neverFatal,
    stomp: isFatalStompClose,
    websocket: neverFatal,
};

/** Whether a close is the server asking to be left alone: nothing failed, and no one dials again. */
const FAREWELL: Record<SocketTransport, (code: number) => boolean> = {
    graphql: neverFatal,
    mqtt: neverFatal,
    socketio: neverFatal,
    // No content, as the status of the answer.
    sse: (code) => code === 204,
    stomp: neverFatal,
    websocket: neverFatal,
};

function neverFatal(): boolean {
    return false;
}

/** Whether the close of a connection of this transport is one a retry cannot mend. */
export function isFatalClosure(transport: SocketTransport, closure: SocketClosure): boolean {
    return FATAL_CLOSE[transport](closure.code);
}

/** Whether the close of a connection of this transport asks for no new attempt at all. */
export function isFarewell(transport: SocketTransport, closure: SocketClosure): boolean {
    return FAREWELL[transport](closure.code);
}
