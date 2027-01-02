import { describe, expect, it } from 'vitest';

import { KeepaliveExpiredError } from '../../src/client/keepalive-expired-error.js';
import { sseEndErrorOf } from '../../src/sse/sse-line-error.js';
import { SseUnreadableError } from '../../src/sse/sse-unreadable-error.js';

function raised(code: string): NodeJS.ErrnoException {
    return Object.assign(new Error('what the decoder said'), { code });
}

describe('why an open event stream broke', () => {
    it.each([
        'Z_DATA_ERROR',
        'Z_NEED_DICT',
        'ERR_BROTLI_DECOMPRESSION_FAILED',
        'ERR__ERROR_FORMAT_PADDING_1',
        'ZSTD_error_prefix_unknown',
    ])('cannot read a body its decoder refuses with %s', (code) => {
        const said = sseEndErrorOf(undefined, raised(code));

        expect(said).toBeInstanceOf(SseUnreadableError);
        expect(said).toMatchObject({
            reason: 'unreadable',
            message: 'the compressed stream cannot be read: what the decoder said',
        });
        // Our words and the decoder's: the server answered none of them.
        expect(said).not.toHaveProperty('answer');
    });

    it('takes a timeout for a probe nobody answered', () => {
        expect(sseEndErrorOf(raised('ETIMEDOUT'), undefined)).toBeInstanceOf(KeepaliveExpiredError);
    });
});

describe('how a stream stopped', () => {
    it('is no failure when neither the line nor the decoder raised one', () => {
        expect(sseEndErrorOf(undefined, undefined)).toBeUndefined();
    });

    /** The decoder is left short by the cut, and saying so would hide what happened. */
    it('is the cut when the decoder was only left short by it', () => {
        const cut = raised('ECONNRESET');

        expect(sseEndErrorOf(cut, raised('Z_BUF_ERROR'))).toBe(cut);
    });

    it('is a coding that cannot be read, however the line went', () => {
        const said = sseEndErrorOf(raised('ECONNRESET'), raised('Z_DATA_ERROR'));

        expect(said).toBeInstanceOf(SseUnreadableError);
    });

    /** Zlib says this of a body that ends before its compression does. */
    it('is what the decoder raised of a body that ended short', () => {
        const short = raised('Z_BUF_ERROR');

        expect(sseEndErrorOf(undefined, short)).toBe(short);
    });
});
