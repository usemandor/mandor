import { serverAnswerOf } from '../client/server-answer.js';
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
            `the socket closed before it opened: ${wordsOf(cause, reason)}${closedWith(closure)}`,
            {
                cause,
            },
        );
        this.name = 'SocketOpenError';
        this.answer = serverAnswerOf(cause);
    }
}

/** The close the server answered with, in its own words, or nothing when there was none to keep. */
function closedWith(closure: SocketClosure | undefined): string {
    if (closure === undefined) {
        return '';
    }

    return ` (closed with ${`${String(closure.code)} ${closure.reason}`.trim()})`;
}

/** Advice Node appends about its own flags, which nobody can follow from here. */
const NODE_ADVICE =
    /; if the root CA is installed locally, try running Node\.js with --use-system-ca/u;

/**
 * What the libraries raised, in words, and never none: Node fails a name with several addresses
 * with an aggregate that has no message, so the words are those of each attempt, each once.
 */
function wordsOf(cause: unknown, reason: SocketFailureReason): string {
    const attempts: readonly unknown[] = cause instanceof AggregateError ? cause.errors : [];
    const said = [cause, ...attempts].flatMap((one) =>
        one instanceof Error ? [one.message.replace(NODE_ADVICE, '').trim()] : [],
    );
    const words = [...new Set(said.filter((line) => line !== ''))];

    return words.length > 0 ? words.join('; ') : reason;
}
