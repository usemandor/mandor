import { sizeNameOf } from '@mandor/schema';

/**
 * A token or a metadata document is a few kilobytes. A body past this is a
 * server gone wrong, and reading it whole would fill the memory of the main process before the
 * deadline came.
 */
const BODY_LIMIT = 1024 * 1024;

/** What an answer past the limit fails with, as it came or unpacked. */
export function bodyTooLarge(maxBytes: number): Error {
    return new Error(`the answer is larger than ${sizeNameOf(maxBytes)}`);
}

/** The body read chunk by chunk; past the limit the stream is cancelled and the read fails. */
export async function boundedBody(
    body: AsyncIterable<Uint8Array>,
    maxBytes: number = BODY_LIMIT,
): Promise<Uint8Array<ArrayBuffer>> {
    const chunks: Uint8Array[] = [];
    let size = 0;

    for await (const chunk of body) {
        size += chunk.byteLength;

        if (size > maxBytes) {
            throw bodyTooLarge(maxBytes);
        }

        chunks.push(chunk);
    }

    return new Uint8Array(Buffer.concat(chunks));
}
