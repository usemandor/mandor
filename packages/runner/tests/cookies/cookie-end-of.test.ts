import { Cookie } from 'tough-cookie';
import { describe, expect, it } from 'vitest';

import { cookieEndOf } from '../../src/cookies/cookie-end-of.js';

const NOW = new Date('2026-09-30T10:00:00.000Z');

function endOf(line: string): string | null {
    const cookie = Cookie.parse(line);

    expect(cookie).toBeDefined();

    return cookie === undefined ? null : (cookieEndOf(cookie, NOW)?.toISOString() ?? null);
}

describe('when a cookie stops being sent', () => {
    it.each([
        ['a=1', null],
        ['a=1; Max-Age=60', '2026-09-30T10:01:00.000Z'],
        ['a=1; Max-Age=99999999999999', '+275760-09-13T00:00:00.000Z'],
        ['a=1; Max-Age=0', '1970-01-01T00:00:00.000Z'],
    ])('reads %s', (line, end) => {
        expect(endOf(line)).toBe(end);
    });
});
