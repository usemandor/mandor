import { describe, expect, it } from 'vitest';

import { KeepaliveExpiredError } from '../../src/client/keepalive-expired-error.js';
import { sseLineErrorOf } from '../../src/sse/sse-line-error.js';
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
        const said = sseLineErrorOf(raised(code));

        expect(said).toBeInstanceOf(SseUnreadableError);
        expect(said).toMatchObject({
            reason: 'unreadable',
            answer: 'the compressed stream cannot be read: what the decoder said',
        });
    });

    /** Zlib says this of a body that ends before its compression does. */
    it('leaves a body cut short as it was raised', () => {
        const cut = raised('Z_BUF_ERROR');

        expect(sseLineErrorOf(cut)).toBe(cut);
    });

    it('takes a timeout for a probe nobody answered', () => {
        expect(sseLineErrorOf(raised('ETIMEDOUT'))).toBeInstanceOf(KeepaliveExpiredError);
    });
});
