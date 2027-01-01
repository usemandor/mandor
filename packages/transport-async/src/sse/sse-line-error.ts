import { KeepaliveExpiredError } from '../client/keepalive-expired-error.js';
import { SseUnreadableError } from './sse-unreadable-error.js';

/**
 * What the decoders raise for bytes that are not what they were named: zlib, Brotli and Zstandard.
 * One cut short of its end is not among them, as a stream is allowed to end anywhere.
 */
const BROKEN_CODING = /^(?:Z_DATA_ERROR|Z_NEED_DICT|ERR_BROTLI|ERR__|ZSTD_)/u;

/** Why an open stream broke. It writes nothing, so only a probe can be what timed out. */
export function sseLineErrorOf(error: NodeJS.ErrnoException): Error {
    if (error.code === 'ETIMEDOUT') {
        return new KeepaliveExpiredError();
    }

    if (BROKEN_CODING.test(error.code ?? '')) {
        return new SseUnreadableError(error);
    }

    return error;
}
