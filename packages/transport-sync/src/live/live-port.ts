import type { StreamEvent } from '@mandor/event-stream';

import type { SyncResponse } from '../response/sync-response.js';
import type { SyncHeadSizes } from '../response/sync-head-sizes.js';

/**
 * The head of an event stream, told while its body is still on its way. Its total time is not
 * known yet and reads zero: whoever watches has a clock of its own.
 */
export type LiveHead = Pick<
    SyncResponse,
    'headers' | 'httpVersion' | 'status' | 'statusText' | 'timings'
> & {
    /** What the two heads weigh; of the body nothing is known yet. */
    sizes: SyncHeadSizes;
};

/** What one piece of the body brought. */
export type LivePiece = {
    /** The bytes of the body received so far, as they crossed the wire. */
    transferredBytes: number;
    events: StreamEvent[];
};

/** Hears the body of one stream. */
export type LiveReader = {
    arrived: (piece: LivePiece) => void;
    /** An event passed the limit: it is not told, and the body goes on. */
    oversize: () => void;
};

/**
 * Watches an answer of `text/event-stream` as it comes. It changes nothing: the body is read,
 * kept and limited as without it. Neither it nor what it opens may throw.
 */
export type LivePort = {
    /** The largest event it is told, in bytes. */
    maxEventBytes: number;
    /**
     * The timeout of the request ends the stream too. Absent, it is the wait for the answer to
     * start: whoever watches a stream ends it, and one may last for hours.
     */
    timed?: boolean | undefined;
    /** Asked once, with the head of the answer that stays: what it returns hears the body. */
    open: (head: LiveHead) => LiveReader | undefined;
};
