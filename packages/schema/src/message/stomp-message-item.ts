import type { RequestLine } from '../request/request-line.js';
import type { MessageFields } from './message-fields.js';

/** One reusable message of the collection, for a STOMP connection. */
export type StompMessageItem = MessageFields & {
    /** Where it is sent. It takes a template, and it is absent until somebody names it. */
    destination?: string | undefined;
    /** Whether the broker is asked to say it took the message; absent asks. */
    receipt?: boolean | undefined;
    /** The headers of the frame beside the ones the protocol writes. */
    headers?: RequestLine[] | undefined;
};
