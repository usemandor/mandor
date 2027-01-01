/**
 * How big the heads of the exchange were, counted as HTTP/1.1 text: the start line, one line
 * per header and the blank line that closes them. Over HTTP/2 the wire compresses heads, so
 * the count is what the head says, not what it cost. The request head adds the `host` line
 * and, with a body, the `content-length` line the transport writes on its own.
 */
export type SyncHeadSizes = {
    headerBytes: number;
    requestHeaderBytes: number;
    requestBodyBytes: number;
};
