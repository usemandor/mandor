import type { StompHeader } from './stomp-frame.js';

/**
 * Who answers for a message: the server by itself, the person for it and all before it, or the
 * person for that one.
 */
export type StompAckMode = 'auto' | 'client' | 'client-individual';

/** What STOMP takes to subscribe, beyond the destination. */
export type StompSubscriptionOptions = {
    /** `auto` when missing. */
    ack?: StompAckMode | undefined;
    /** Headers of the person's own, after ours: the first of a name is the one that counts. */
    headers?: readonly StompHeader[] | undefined;
};

/** What STOMP takes to send, beyond destination, content type and headers. */
export type StompDelivery = {
    /** Ask the server to confirm it took the frame. */
    receipt?: boolean | undefined;
    /** The open transaction the message belongs to. */
    transaction?: string | undefined;
};
