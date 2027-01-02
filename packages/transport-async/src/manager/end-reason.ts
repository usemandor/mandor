import {
    socketFailureReasonOf,
    type SocketFailureReason,
} from '../client/socket-failure-reason.js';
import { ACK_TIMEOUT_CLOSE } from '../graphql/ack-timeout-close.js';
import type { SocketClosure } from './connection-manager-events.js';

/** From here up a close code is the server's own, of its application and not of the protocol. */
const OWN_CODES = 4_000;

/** What this side leaves with when its greeting gets no answer. */
const UNANSWERED: number = ACK_TIMEOUT_CLOSE.code;

/**
 * Why an attempt ended: what the error it raised names or, when it raised none, what its close
 * says. A server that closes with a code of its own before the connection is usable turned it
 * down, unless the code is the one this side leaves with when a greeting gets no answer; any other
 * close is only a close.
 */
export function endReasonOf(error: unknown, closure: SocketClosure): SocketFailureReason {
    if (error !== undefined) {
        return socketFailureReasonOf(error);
    }

    if (closure.code === UNANSWERED) {
        return 'timeout';
    }

    return closure.code >= OWN_CODES ? 'rejected' : 'closed';
}
