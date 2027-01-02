import { localEndOf } from './operation-end.js';
import type { ActivityRecord } from './ws-activity.js';

/** A refusal that answers nothing in particular: the ERROR a STOMP server hangs up with. */
function isBrokerRefusal({ refused, replyTo }: ActivityRecord): boolean {
    return refused === true && replyTo === undefined;
}

/** What a call puts on the timeline besides its messages: its start, metadata and end. */
function isSaidOfACall({ grpc }: ActivityRecord): boolean {
    return grpc !== undefined && grpc.frame !== 'message' && grpc.frame !== 'unreadable';
}

/**
 * Whether a record is a frame that crossed the socket. The app also writes lines of its own
 * between the frames — an operation the dropped socket left without an end, a wait for an answer
 * that ran out or lost its connection, a send that never left — and those carry a direction only
 * to sit in the timeline. What a broker says of the connection or of what it turned down is no
 * message either, and nor is what is said of a call.
 */
export function crossedTheWire(record: ActivityRecord): boolean {
    return (
        localEndOf(record) === undefined &&
        record.timedOut !== true &&
        record.lost !== true &&
        record.unsent !== true &&
        record.broker === undefined &&
        record.subscription === undefined &&
        !isBrokerRefusal(record) &&
        !isSaidOfACall(record)
    );
}
