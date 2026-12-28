import { createHash } from 'node:crypto';

/** How long the ids of a repo that names its content by SHA-256 are; the others are SHA-1. */
const SHA256_LENGTH = 64;

/**
 * The id git gives a file holding `text`, in a repo whose ids are as long as `like`: two texts
 * are compared without reading the one git already has.
 */
export function blobIdOf(text: string, like: string): string {
    const algorithm = like.length === SHA256_LENGTH ? 'sha256' : 'sha1';

    return createHash(algorithm)
        .update(`blob ${String(Buffer.byteLength(text))}\0${text}`)
        .digest('hex');
}
