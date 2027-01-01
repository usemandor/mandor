import { localEndOf } from './operation-end.js';
import type { ActivityRecord } from './ws-activity.js';

/**
 * Whether a record is a frame that crossed the socket. The app also writes lines of its own
 * between the frames — an operation the dropped socket left without an end, a wait for an answer
 * that ran out or lost its connection, a send that never left — and those carry a direction only
 * to sit in the timeline.
 */
export function crossedTheWire(record: ActivityRecord): boolean {
    return (
        localEndOf(record) === undefined &&
        record.timedOut !== true &&
        record.lost !== true &&
        record.unsent !== true &&
        record.broker === undefined &&
        record.subscription === undefined
    );
}
