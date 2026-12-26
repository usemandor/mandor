import { mediaTypeOf } from '@mandor/interop-core';
import type { MessagePayloadType } from '@mandor/schema';

/**
 * The content type a document says for each way a message reads its payload. JSON is what a
 * document means when it says nothing, so it is the one an export never writes.
 */
export const CONTENT_TYPES: Readonly<Record<MessagePayloadType, string>> = {
    json: 'application/json',
    text: 'text/plain',
    binary: 'application/octet-stream',
};

/** What a message says of the way it is read; one of JSON says nothing. */
export const CONTENT_TYPE_SAID: Readonly<
    Record<MessagePayloadType, { contentType?: string | undefined }>
> = {
    json: {},
    text: { contentType: CONTENT_TYPES.text },
    binary: { contentType: CONTENT_TYPES.binary },
};

/** The media types that name a way of reading a payload, whatever else the document says. */
const PAYLOAD_TYPES_OF_MEDIA = new Map<string, MessagePayloadType>([
    ['application/octet-stream', 'binary'],
    ['text/plain', 'text'],
]);

/**
 * How a message reads its payload, by the content type the document gives it: an octet stream is
 * binary, any text is text, and what is not named is JSON — what the message is until somebody
 * says otherwise.
 */
export function payloadTypeOfContent(contentType: string | undefined): MessagePayloadType {
    const media = mediaTypeOf(contentType ?? '');

    return PAYLOAD_TYPES_OF_MEDIA.get(media) ?? (media.startsWith('text/') ? 'text' : 'json');
}
