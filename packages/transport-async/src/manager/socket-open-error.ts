import { failureAnswerOf, libraryWordsOf } from '../client/failure-answer.js';
import type { SocketFailureReason } from '../client/socket-failure-reason.js';
import type { SocketClosure } from './connection-manager-events.js';

/**
 * A socket that ended before it opened. The reason decides what the window says, unless the
 * server closed it with a code that says why — a GraphQL server turning down the `connection_init`
 * — which then rides as the closure; what the libraries raised rides as the cause, and its words
 * go in the message, for the log, and what the server answered for itself in `answer`.
 */
export class SocketOpenError extends Error {
    readonly answer: string | undefined;

    constructor(
        readonly reason: SocketFailureReason,
        cause: unknown,
        readonly closure?: SocketClosure | undefined,
    ) {
        super(
            `the socket closed before it opened: ${libraryWordsOf(cause) ?? reason}${closedWith(closure)}`,
            {
                cause,
            },
        );
        this.name = 'SocketOpenError';
        this.answer = failureAnswerOf(reason, cause);
    }
}

/** The close the server answered with, in its own words, or nothing when there was none to keep. */
function closedWith(closure: SocketClosure | undefined): string {
    if (closure === undefined) {
        return '';
    }

    return ` (closed with ${`${String(closure.code)} ${closure.reason}`.trim()})`;
}
