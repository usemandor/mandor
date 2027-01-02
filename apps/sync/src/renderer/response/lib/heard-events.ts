import { EventStreamParser, LatestEvents, type StreamEvent } from '@mandor/event-stream';
import { LIVE_BYTES_KEPT, LIVE_EVENT_BYTES, LIVE_EVENTS_KEPT } from '@mandor/ipc';

/** One event of an answer as its list draws it. */
export type HeardEvent = StreamEvent & {
    /** When it arrived, in milliseconds of the epoch; a body read back does not say. */
    at?: number | undefined;
    /** How long after the one before it, when both moments are known and none went between. */
    sinceMs?: number | undefined;
    /** Its place in the stream, which stays its own when older ones are let go. */
    seq: number;
};

/** The events a list holds, and how many it left out. */
export type HeardList = {
    events: readonly HeardEvent[];
    dropped: number;
    oversized: number;
};

/** The ceiling of what a window lists of one answer. */
export const HEARD_BOUNDS = { events: LIVE_EVENTS_KEPT, bytes: LIVE_BYTES_KEPT };

/** The events a whole body carries, under the same ceiling as the ones heard while it arrived. */
export function eventsOfBody(bytes: Uint8Array): HeardList {
    const latest = new LatestEvents<HeardEvent>(HEARD_BOUNDS);
    let seq = 0;
    let oversized = 0;
    const parser = new EventStreamParser(
        (event) => {
            latest.add([{ ...event, seq: (seq += 1) }]);
        },
        LIVE_EVENT_BYTES,
        {},
        () => {
            oversized += 1;
        },
    );

    parser.push(bytes);

    return { events: latest.events, dropped: latest.dropped, oversized };
}
