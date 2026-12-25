import { fetch, type RequestInit } from 'undici';

import { boundedBody } from './bounded-body.js';
import { dispatcherFor } from './dispatcher-for.js';
import type { NetworkFor } from './network-for.js';

/** Statuses whose answer carries no body: a response built with one is refused. */
const BODILESS = new Set([101, 103, 204, 205, 304]);

/**
 * A fetch that reaches each url the way the requests of the apps do: through the proxy of this
 * machine, with the authorities it adds and the client certificate of the host. The answer is
 * read whole before the dispatcher goes, so no socket outlives the request. It is destroyed, not
 * closed: closing waits for a dial still under way, and a cancel would wait with it.
 */
export function fetchThrough(
    networkFor: NetworkFor,
): (url: string, init: RequestInit) => Promise<Response> {
    return async (url, init) => {
        const dispatcher = dispatcherFor(await networkFor(url));

        try {
            const answer = await fetch(url, { ...init, dispatcher });
            const body =
                BODILESS.has(answer.status) || answer.body === null
                    ? null
                    : await boundedBody(answer.body);

            return new Response(body, {
                headers: [...answer.headers],
                status: answer.status,
                statusText: answer.statusText,
            });
        } finally {
            await dispatcher.destroy();
        }
    };
}
