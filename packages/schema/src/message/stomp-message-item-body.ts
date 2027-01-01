import { messageFieldsBody } from './message-fields-body.js';
import type { StompMessageItem } from './stomp-message-item.js';

/** The keys a STOMP message writes beside the envelope of the collection. */
export function stompMessageItemBody(message: StompMessageItem): Record<string, unknown> {
    const { destination, receipt, headers } = message;

    return {
        destination: destination?.trim() === '' ? undefined : destination,
        receipt: receipt === false ? false : undefined,
        headers,
        ...messageFieldsBody(message),
    };
}
