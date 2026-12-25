/**
 * A token, a metadata document or what a script reads is a few kilobytes. A body past this is a
 * server gone wrong, and reading it whole would fill the memory of the main process before the
 * deadline came.
 */
export const BODY_LIMIT = 1024 * 1024;

/** What an answer past the limit fails with, as it came or unpacked. */
export function bodyTooLarge(): Error {
    return new Error(`the answer is larger than ${String(BODY_LIMIT)} bytes`);
}

/** The body read chunk by chunk; past the limit the stream is cancelled and the read fails. */
export async function boundedBody(
    body: AsyncIterable<Uint8Array>,
): Promise<Uint8Array<ArrayBuffer>> {
    const chunks: Uint8Array[] = [];
    let size = 0;

    for await (const chunk of body) {
        size += chunk.byteLength;

        if (size > BODY_LIMIT) {
            throw bodyTooLarge();
        }

        chunks.push(chunk);
    }

    return new Uint8Array(Buffer.concat(chunks));
}
