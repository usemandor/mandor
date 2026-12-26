import { CloseCode } from 'graphql-ws/client';

/** How a socket ends when the server did not acknowledge the greeting in time. */
export const ACK_TIMEOUT_CLOSE = {
    code: CloseCode.ConnectionAcknowledgementTimeout,
    reason: 'Connection acknowledgement timeout',
} as const;

/** The code of a socket that ended with no closing frame from the other side, RFC 6455. */
const NO_CLOSE_CODE = 1006;

/**
 * What to report of a close: a server that acknowledges nothing and answers no closing frame
 * either gives no code of its own, and the socket ended for the greeting it left unanswered.
 */
export function reportedClose(ackExpired: boolean, code: number, reason: string): [number, string] {
    return ackExpired && code === NO_CLOSE_CODE
        ? [ACK_TIMEOUT_CLOSE.code, ACK_TIMEOUT_CLOSE.reason]
        : [code, reason];
}
