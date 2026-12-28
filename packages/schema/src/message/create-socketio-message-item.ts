import { parseWith } from '../format/parse-with.js';
import type { BinaryEncoding } from './binary-encoding.js';
import { ownEventOf } from './event-of-message.js';
import type { MessagePayloadType } from './message-payload-type.js';
import type { SocketIoMessageItem } from './socketio-message-item.js';
import { socketIoMessageItemSchema } from './socketio-message-item-schema.js';

export type CreateSocketIoMessageItemInput = {
    name: string;
    event?: string | undefined;
    payload?: string | undefined;
    description?: string | undefined;
    payloadType?: MessagePayloadType | undefined;
    binaryEncoding?: BinaryEncoding | undefined;
    schema?: string | undefined;
};

/** Makes a Socket.IO message with nothing but a name, which is then the event it emits. */
export function createSocketIoMessageItem(
    input: CreateSocketIoMessageItemInput,
): SocketIoMessageItem {
    return parseWith(socketIoMessageItemSchema, { ...input, event: ownEventOf(input) });
}
