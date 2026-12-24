import { messageFieldsBody } from './message-fields-body.js';
import type { MessageItem } from './message-item.js';

/** The keys a message writes beside the envelope of the collection. */
export function messageItemBody(message: MessageItem): Record<string, unknown> {
    return { channel: message.channel, ...messageFieldsBody(message) };
}
