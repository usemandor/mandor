import { sendAuthorized } from '../auth/send-authorized.js';
import { sendWithCookies } from '../cookie/send-with-cookies.js';
import type { LiveHead } from '../live/live-port.js';
import { liveUnless } from '../live/live-unless.js';
import { AfterRedirectError } from './after-redirect-error.js';
import type { RedirectHop } from './redirect-hop.js';
import { heldByGuard, leadsToHttp, redirectedRequest } from './redirected-request.js';
import type { SyncRequest } from '../request/sync-request.js';
import { headersOnWire } from '../request/wire-headers.js';
import type { SyncResponse } from '../response/sync-response.js';
import { CutResponseError } from '../send/cut-response-error.js';
import { SyncSendError } from '../send/sync-send-error.js';

/** One send of one hop. The transport closes over its agent and timings; the loop sees only this. */
export type SendOne = (request: SyncRequest) => Promise<SyncResponse>;

export type RedirectedOutcome = {
    /** The response of the last hop, or of the only send when nothing was followed. */
    response: SyncResponse;
    hops: RedirectHop[];
    /** The URL whose 3xx was not followed because the hop would take a secret elsewhere. */
    heldAt?: string;
    /** Where a 3xx led that is no http(s) destination: it is not followed, the 3xx is the answer. */
    redirectNotFollowed?: string;
};

const REDIRECT_STATUS = new Set([301, 302, 303, 307, 308]);

/** Where a redirect goes, or nothing when it names no destination that reads as one. */
function locationOf(
    headers: readonly (readonly [string, string])[],
    base: string,
): string | undefined {
    const [, location = ''] = headers.find(([name]) => name.toLowerCase() === 'location') ?? [];

    // Empty resolves to the very URL that was asked: following it asks it again, to the limit.
    return location !== '' && URL.canParse(location, base) ? location : undefined;
}

/** Whether the loop asks again after this head: a redirect it follows. */
function goesOn(request: SyncRequest, { status, headers }: LiveHead): boolean {
    const location = locationOf(headers, request.url);

    if (!REDIRECT_STATUS.has(status) || !request.redirects.follow || location === undefined) {
        return false;
    }

    return leadsToHttp(location, request.url) && !heldByGuard(request, status, location);
}

/** The request as one turn of the loop sends it, watched only if its answer is the one that stays. */
function leavingOf(asked: SyncRequest, live: SyncRequest['live']): SyncRequest {
    return {
        ...asked,
        // What a signature covers is what leaves, not what was typed about the connection.
        headers: headersOnWire(asked.headers, asked.body),
        live: liveUnless(live, (head) => goesOn(asked, head)),
    };
}

/** A failure after a redirect says so, and a response cut there still says where it came through. */
function redirected(error: unknown, hops: RedirectHop[]): unknown {
    if (error instanceof CutResponseError) {
        error.response = { ...error.response, redirects: hops };

        return error;
    }

    return hops.length === 0 ? error : new AfterRedirectError(error);
}

/**
 * The redirect loop: send, and while the response redirects and the request says follow,
 * build the next request and send it. Each hop of the first origin carries the credentials its
 * scheme works out against it, a Digest retry included. The three security rules (scheme, downgrade,
 * credentials) live in `redirectedRequest`, so no consumer can skip them. Passing the
 * maximum dies with `redirect-limit`; a 3xx without a usable location is answered as-is,
 * because there is nothing to follow. One that leads to another scheme, as the sign-in of a mobile
 * app ends, is answered as-is with `redirectNotFollowed` naming where it led: `file:` is never read.
 * A hop the guard of a send a script shaped holds is answered as-is too, with `heldAt` naming where
 * it stopped.
 */
export async function followRedirects(
    request: SyncRequest,
    sendOne: SendOne,
): Promise<RedirectedOutcome> {
    const hops: RedirectHop[] = [];
    const origin = new URL(request.url).origin;
    let current = request;

    for (;;) {
        const leaving = leavingOf(current, request.live);
        const response = await sendAuthorized(leaving, origin, (one) =>
            sendWithCookies(one, sendOne),
        ).catch((error: unknown) => {
            throw redirected(error, hops);
        });

        const location = locationOf(response.headers, current.url);
        const redirects = REDIRECT_STATUS.has(response.status) && current.redirects.follow;

        if (!redirects || location === undefined) {
            return { response, hops };
        }

        if (!leadsToHttp(location, current.url)) {
            return { response, hops, redirectNotFollowed: location };
        }

        if (hops.length >= current.redirects.max) {
            throw new SyncSendError(
                'redirect-limit',
                `more than ${String(current.redirects.max)} redirects`,
            );
        }

        if (heldByGuard(current, response.status, location)) {
            return { response, hops, heldAt: current.url };
        }

        const { request: next, strippedHeaders } = redirectedRequest(
            current,
            response.status,
            location,
        );

        const { url: to, method } = next;

        hops.push({ status: response.status, from: current.url, to, method, strippedHeaders });
        current = next;
    }
}
