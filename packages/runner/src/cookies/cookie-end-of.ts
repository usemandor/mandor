import type { Cookie } from 'tough-cookie';

/** The last moment with a year of four digits, all a `Set-Cookie` line has room for. */
const LAST_MOMENT_MS = Date.UTC(9999, 11, 31, 23, 59, 59);

/**
 * When a cookie stops being sent; none for one that lasts the session. A `Max-Age` past what a
 * line can write ends at the last date it can, and one of zero or less ended long ago: the server
 * is deleting the cookie, not handing out one of the session.
 */
export function cookieEndOf(cookie: Cookie, now?: Date): Date | null {
    const end = cookie.expiryTime(now);

    if (end === undefined || end === Infinity) {
        return null;
    }

    return new Date(Math.min(Math.max(end, 0), LAST_MOMENT_MS));
}
