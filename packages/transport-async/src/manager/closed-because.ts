import { failureAnswerOf } from '../client/failure-answer.js';
import { serverAnswerOf } from '../client/server-answer.js';
import type { SocketFailureReason } from '../client/socket-failure-reason.js';
import type { ConnectionStatePush } from './connection-manager-events.js';

/** The reasons a live socket ends that are told with it: a drop that names one says so. */
const TOLD: ReadonlySet<SocketFailureReason> = new Set([
    'keepalive',
    'too-large',
    'protocol',
    'foreign',
    'unreadable',
]);

/**
 * What the retry push says of why the attempt before it ended, and what the server said of it
 * when it said anything. A live socket that only dropped says nothing: there is nothing to know.
 * One the server said something about before hanging up did not only drop. A refusal of a line
 * already open, as an ERROR of STOMP, is told by the words alone: `rejected` speaks of a
 * connection that was never let in.
 */
export function closedBecause(
    dropped: boolean,
    reason: SocketFailureReason,
    error: unknown,
): Pick<ConnectionStatePush, 'answer' | 'reason'> {
    // A drop with nothing to say stays quiet; an attempt that failed is never left without words.
    const answer = dropped ? serverAnswerOf(error) : failureAnswerOf(reason, error);

    if (dropped && !TOLD.has(reason) && answer === undefined) {
        return {};
    }

    if (dropped && reason === 'rejected' && answer !== undefined) {
        return { answer };
    }

    return { reason, ...(answer === undefined ? {} : { answer }) };
}
