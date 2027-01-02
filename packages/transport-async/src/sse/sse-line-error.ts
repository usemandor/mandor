import { KeepaliveExpiredError } from '../client/keepalive-expired-error.js';
import { SseUnreadableError } from './sse-unreadable-error.js';

/**
 * What the decoders raise for bytes that are not what they were named: zlib, Brotli and Zstandard.
 * One cut short of its end is not among them, as a stream is allowed to end anywhere.
 */
const BROKEN_CODING = /^(?:Z_DATA_ERROR|Z_NEED_DICT|ERR_BROTLI|ERR__|ZSTD_)/u;

function isBroken(error: NodeJS.ErrnoException): boolean {
    return BROKEN_CODING.test(String(error.code));
}

/**
 * Why a stream stopped, out of what its line raised and what its decoder did, or nothing when it
 * ended well. A broken coding is what it is however the line went; a decoder left short by a cut
 * says nothing the cut does not.
 */
export function sseEndErrorOf(
    line: Error | undefined,
    coding: NodeJS.ErrnoException | undefined,
): Error | undefined {
    const cause = coding !== undefined && isBroken(coding) ? coding : (line ?? coding);

    return cause === undefined ? undefined : sseLineErrorOf(cause);
}

/** The failure as it is told. A stream writes nothing, so only a probe can be what timed out. */
function sseLineErrorOf(error: NodeJS.ErrnoException): Error {
    if (error.code === 'ETIMEDOUT') {
        return new KeepaliveExpiredError();
    }

    if (isBroken(error)) {
        return new SseUnreadableError(error);
    }

    return error;
}
