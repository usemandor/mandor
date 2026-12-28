import { describe, expect, it } from 'vitest';

import { cookieBytes, cookieOfLine, isSendable } from '../../src/cookies/cookie-bytes.js';

describe('the bytes of a cookie', () => {
    it('writes a cookie read as UTF-8 back as UTF-8', () => {
        const line = Buffer.from('a=€').toString('latin1');
        const cookie = cookieOfLine(line);

        expect(cookie?.value).toBe('€');
        expect(cookie && cookieBytes(cookie)).toBe(line);
    });

    it('makes no cookie of a line that is none', () => {
        expect(cookieOfLine('nothing here')).toBeUndefined();
    });

    it('lets a tab through and no other control character', () => {
        expect(['a=b\tc', 'a=b\x7f', 'a=b\r', 'a=b\0'].map(isSendable)).toEqual([
            true,
            false,
            false,
            false,
        ]);
    });
});
