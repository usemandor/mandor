import type { RequestLine, SendableItem, SendableKind } from '@mandor/schema';

/** What was typed and is on its way to the file: the draft, and what the disk last held. */
export type PendingRequest = { before: SendableItem | undefined; request: SendableItem };

export type RequestsSlice = {
    /**
     * What a request saved nowhere held in the kinds it left, by kind: it comes back if the
     * request returns to one. It lives in the window only; no file and no session hold it.
     */
    asides: Record<string, Partial<Record<SendableKind, SendableItem>>>;
    /**
     * The rows the url bar left out of the query, by resource, to offer again when it spells them:
     * a row written back is the one it was. They live in the window, as long as the request is open.
     */
    gone: Record<string, readonly RequestLine[]>;
    /** What the disk said, filed under the resource so two views of one item share one answer. */
    requests: Record<string, SendableItem>;
    /** Resources with a read in flight. A second view asks nothing and waits for the first. */
    reading: string[];
    /** The drafts a write is carrying: the strip reads them to say which sections are dirty. */
    pendings: Record<string, PendingRequest | undefined>;
};

export function initialRequestsSlice(): RequestsSlice {
    return { asides: {}, gone: {}, pendings: {}, reading: [], requests: {} };
}
