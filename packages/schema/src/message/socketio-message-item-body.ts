import { ownEventOf } from './event-of-message.js';
import { messageFieldsBody } from './message-fields-body.js';
import type { SocketIoMessageItem } from './socketio-message-item.js';

/** The keys a Socket.IO message writes beside the envelope of the collection. */
export function socketIoMessageItemBody(message: SocketIoMessageItem): Record<string, unknown> {
    return {
        event: ownEventOf(message),
        ...messageFieldsBody(message),
        expectAck: message.expectAck,
    };
}
