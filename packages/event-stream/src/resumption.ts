/** What a stream said about coming back, carried from one attempt to the next. */
export type Resumption = {
    /** The id of the last event; empty when the server reset it. */
    lastEventId?: string | undefined;
    /** The least the server asks to be waited before dialing again. */
    retryMs?: number | undefined;
};
