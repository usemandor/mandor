import { CloseCode } from 'graphql-ws/client';

import { isFatalGraphqlClose } from '../graphql/graphql-fatal-close.js';
import { isFatalStompClose } from '../stomp/stomp-fatal-close.js';
import type { SocketClosure } from './connection-manager-events.js';
import type { SocketTransport } from '../url/assert-socket-url.js';
import { isFatalMqttClose } from '../mqtt/mqtt-fatal-close.js';
import { TOO_LARGE_CLOSE } from '../sse/too-large-close.js';

/** Whether a close ends the tries, by what the protocol of the transport says: the rest has no such code. */
const FATAL_CLOSE: Record<SocketTransport, (code: number) => boolean> = {
    graphql: isFatalGraphqlClose,
    grpc: neverFatal,
    mqtt: isFatalMqttClose,
    socketio: neverFatal,
    // The event past the limit comes again on a stream that goes on from the last id.
    sse: (code) => code === TOO_LARGE_CLOSE,
    stomp: isFatalStompClose,
    websocket: neverFatal,
};

/** Whether a close is the server asking to be left alone: nothing failed, and no one dials again. */
const FAREWELL: Record<SocketTransport, (code: number) => boolean> = {
    graphql: neverFatal,
    grpc: neverFatal,
    mqtt: neverFatal,
    // A server disconnecting a socket asks it not to come back by itself. This side's own
    // leaving closes with the same code, and is not dialled again either.
    socketio: (code) => code === 1000,
    // No content, as the status of the answer.
    sse: (code) => code === 204,
    stomp: neverFatal,
    websocket: neverFatal,
};

/** The closes that turn down the credentials, by transport. STOMP only says it to a CONNECT. */
const CREDENTIALS_CODES: Record<SocketTransport, readonly number[]> = {
    graphql: [CloseCode.Unauthorized],
    grpc: [],
    // Not authorized: the one a broker can hang up with.
    mqtt: [135],
    socketio: [],
    sse: [],
    stomp: [],
    websocket: [],
};

function neverFatal(): boolean {
    return false;
}

/** Whether the close of a connection of this transport is one a retry cannot mend. */
export function isFatalClosure(transport: SocketTransport, closure: SocketClosure): boolean {
    return FATAL_CLOSE[transport](closure.code);
}

/** Whether a close turns down the credentials, which a greeting renewed may mend. */
export function isRefusedCredentials(transport: SocketTransport, closure: SocketClosure): boolean {
    return CREDENTIALS_CODES[transport].includes(closure.code);
}

/** Whether the close of a connection of this transport asks for no new attempt at all. */
export function isFarewell(transport: SocketTransport, closure: SocketClosure): boolean {
    return FAREWELL[transport](closure.code);
}
