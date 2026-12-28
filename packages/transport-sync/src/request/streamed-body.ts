import { createHash } from 'node:crypto';

/**
 * A body too big to hold: it is read where it is while it goes out, as many times as it has to
 * go — a redirect that keeps it, a Digest answer, a signature that hashes it first.
 */
export type StreamedBody = {
    byteLength: number;
    /** The bytes from the first one, a piece at a time. Every call reads them again. */
    chunks: () => AsyncIterable<Uint8Array>;
    /** The same body with its files left out, for whoever reads or judges what was typed. */
    outline?: Uint8Array | undefined;
};

/** The body of a request: its bytes, or where they are read from while it goes. */
export type SendBody = Uint8Array | StreamedBody;

export async function hashOfBody(body: SendBody, algorithm: string): Promise<string> {
    const hash = createHash(algorithm);

    if (body instanceof Uint8Array) {
        return hash.update(body).digest('hex');
    }

    for await (const piece of body.chunks()) {
        hash.update(piece);
    }

    return hash.digest('hex');
}
