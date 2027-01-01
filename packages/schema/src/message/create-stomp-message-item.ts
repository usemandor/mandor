import { parseWith } from '../format/parse-with.js';
import type { RequestLine } from '../request/request-line.js';
import type { BinaryEncoding } from './binary-encoding.js';
import type { MessagePayloadType } from './message-payload-type.js';
import type { StompMessageItem } from './stomp-message-item.js';
import { stompMessageItemSchema } from './stomp-message-item-schema.js';

export type CreateStompMessageItemInput = {
    name: string;
    destination?: string | undefined;
    receipt?: boolean | undefined;
    headers?: RequestLine[] | undefined;
    payload?: string | undefined;
    description?: string | undefined;
    payloadType?: MessagePayloadType | undefined;
    binaryEncoding?: BinaryEncoding | undefined;
    schema?: string | undefined;
};

/** Makes a STOMP message with nothing but a name; the destination is what the person writes next. */
export function createStompMessageItem(input: CreateStompMessageItemInput): StompMessageItem {
    return parseWith(stompMessageItemSchema, input);
}
