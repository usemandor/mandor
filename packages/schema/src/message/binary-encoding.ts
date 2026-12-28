import type { MessagePayloadType } from './message-payload-type.js';

/** How the text of a binary payload is written; text, as UTF-8, is what nothing said means. */
export const BINARY_ENCODINGS = ['text', 'base64', 'hex'] as const;

export type BinaryEncoding = (typeof BINARY_ENCODINGS)[number];

/** What a file keeps of the choice: only a binary payload that is not plain text says it. */
export function storedBinaryEncoding(
    payloadType: MessagePayloadType,
    encoding: BinaryEncoding | undefined,
): BinaryEncoding | undefined {
    return payloadType === 'binary' && encoding !== 'text' ? encoding : undefined;
}

/** What a send says of its bytes: a binary payload always names how to read them. */
export function sentBinaryEncoding(
    payloadType: MessagePayloadType,
    encoding: BinaryEncoding | undefined,
): BinaryEncoding | undefined {
    if (payloadType !== 'binary') {
        return undefined;
    }

    return encoding ?? 'text';
}
