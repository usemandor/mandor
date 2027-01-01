import {
    type CollectionItem,
    STOMP_MESSAGE_ITEM_KIND,
    stompMessageItemSchema,
} from '@mandor/schema';

import type { InteropStompSend } from '../ir/interop-document.js';

/** The keys of the body of a STOMP message that say how it is sent. */
export const STOMP_SEND_KEYS = ['destination', 'receipt', 'headers'] as const;

const sendSchema = stompMessageItemSchema.pick({
    destination: true,
    receipt: true,
    headers: true,
});

/**
 * How a STOMP message is sent, for a document to say it; undefined for any other item. One nobody
 * gave a destination says so: its channel takes its name, which is no destination.
 */
export function stompSendOf({ kind, body }: CollectionItem): InteropStompSend | undefined {
    if (kind !== STOMP_MESSAGE_ITEM_KIND) {
        return undefined;
    }

    const { destination, ...send } = sendSchema.catch({}).parse(body);

    return { ...send, ...(destination === undefined ? { isDestinationless: true } : {}) };
}
