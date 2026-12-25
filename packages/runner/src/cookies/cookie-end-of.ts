import type { Cookie } from 'tough-cookie';

/** The furthest moment a `Date` holds, in milliseconds from the epoch. */
const LAST_MOMENT_MS = 8_640_000_000_000_000;

/**
 * When a cookie stops being sent; none for one that lasts the session. A `Max-Age` past what a
 * date holds ends at the last one, and one of zero or less ended long ago: the server is deleting
 * the cookie, not handing out one of the session.
 */
export function cookieEndOf(cookie: Cookie, now?: Date): Date | null {
    const end = cookie.expiryTime(now);

    if (end === undefined || end === Infinity) {
        return null;
    }

    return new Date(Math.min(Math.max(end, 0), LAST_MOMENT_MS));
}
