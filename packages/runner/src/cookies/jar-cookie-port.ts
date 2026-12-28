import type { CookiePort } from '@mandor/transport-sync';
import { cookieCompare, getPublicSuffix, type Cookie, type CookieJar } from 'tough-cookie';

import { cookieBytes, cookieOfLine, isSendable } from './cookie-bytes.js';
import { trimJar } from './trim-jar.js';

/** What a browser keeps of one cookie, name and value together, in bytes (RFC 6265bis, 5.7). */
export const COOKIE_BYTES = 4096;

/**
 * Whether a cookie fits what a browser keeps. Past it, a server could fill the jar with cookies
 * as large as a header allows, and every later send would carry them all.
 */
function fitsBrowser(cookie: Cookie): boolean {
    // One character a byte, and the `=` between name and value.
    return cookieBytes(cookie).length <= COOKIE_BYTES + 1;
}

/**
 * A `Domain` that is a public suffix and the very host that answered — a one-word name of an
 * intranet or of a Docker service — leaves a cookie of that host alone (RFC 6265 §5.3): without
 * the attribute, which the jar would refuse. A suffix above the host stays to be refused.
 */
function ofItsHost(cookie: Cookie, url: string): Cookie {
    const host = new URL(url).hostname;

    if (cookie.domain === host && !getPublicSuffix(host, { ignoreError: true })) {
        cookie.domain = null;
    }

    return cookie;
}

/** A port over a jar that also says whether the answers it saw changed the jar. */
export type JarCookiePort = CookiePort & { changed: () => boolean };

/**
 * The transport's port over a jar. The jar matches domain, path and `Secure` against each hop's
 * URL, so the transport only asks and hands over. A `Set-Cookie` the jar refuses — malformed, for
 * another domain — is dropped with `ignoreError`: a bad line of a server never breaks a send.
 * So is one past the size a browser keeps.
 * An answer that set something is followed by the cap of the jar.
 */
export function jarCookiePort(jar: CookieJar): JarCookiePort {
    let changed = false;

    return {
        header: async (url) => {
            // What `getCookieString` does, each cookie written with its own bytes.
            const header = (await jar.getCookies(url))
                .sort(cookieCompare)
                .map(cookieBytes)
                .filter(isSendable)
                .join('; ');

            return header === '' ? null : header;
        },
        store: async (url, setCookies) => {
            let set = false;

            for (const cookie of setCookies.map(cookieOfLine)) {
                if (cookie === undefined || !fitsBrowser(cookie)) {
                    continue;
                }

                // Sequential on purpose: when a server sets one name twice, the last line wins.
                const kept = await jar.setCookie(ofItsHost(cookie, url), url, {
                    ignoreError: true,
                });

                set ||= kept !== undefined;
            }

            if (set) {
                changed = true;
                await trimJar(jar);
            }
        },
        changed: () => changed,
    };
}
