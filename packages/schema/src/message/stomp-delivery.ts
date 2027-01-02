import type { RequestLine } from '../request/request-line.js';
import type { MessagePayloadType } from './message-payload-type.js';

/** The content type a SEND frame declares for each form of payload. */
const CONTENT_TYPES: Readonly<Record<MessagePayloadType, string>> = {
    binary: 'application/octet-stream',
    json: 'application/json',
    text: 'text/plain',
};

type Sent = {
    payloadType: MessagePayloadType;
    headers?: readonly RequestLine[] | undefined;
    receipt?: boolean | undefined;
};

/**
 * How a STOMP broker is handed one message: its headers, the content type of its payload and
 * whether a RECEIPT is asked for, which it is unless turned off. A content type the person
 * wrote wins: STOMP reads the first of a header repeated. Only `content-type` exactly: header
 * names keep their case, so any other spelling is a header of its own.
 */
export function stompDeliveryOf({ payloadType, headers = [], receipt }: Sent) {
    const named = headers.some((line) => line.enabled && line.key === 'content-type');

    return {
        receipt: receipt !== false,
        properties: named ? {} : { contentType: CONTENT_TYPES[payloadType] },
        ...(headers.length === 0 ? {} : { headers: [...headers] }),
    };
}
