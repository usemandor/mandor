import type { Dispatcher } from 'undici';

import { assertSendable } from '../client/assert-sendable.js';
import { assertUsableCertificate } from '../client/assert-usable-certificate.js';
import type { WsClientOptions } from '../client/dial-options-of.js';
import { credentialsAsHeader } from '../url/url-credentials.js';
import { resumedAfterOf, sseHeadersOf } from './sse-headers.js';

/** One request for a stream: its answer, and the way to cut it at whatever step it is on. */
export type SseDial = {
    response: Promise<Dispatcher.ResponseData>;
    /** Settles once the socket is down. */
    hangUp: () => Promise<void>;
    /** The id the request asked to go on from, when it asked. */
    resumedAfter: string | undefined;
};

/**
 * Asks for the stream. What cannot be sent is thrown here, before anything is dialed. A redirect
 * is answered as it came, as a websocket does: nothing the person wrote is taken elsewhere. The
 * body comes decoded as it arrives, and no clock runs over a stream that stays quiet.
 */
export function dialSse(
    url: URL,
    options: WsClientOptions,
    lastEventId: string | undefined,
): SseDial {
    const { uri, headers } = credentialsAsHeader(url.href, options.headers);
    const sent = sseHeadersOf(headers, lastEventId);

    assertSendable(sent);
    assertUsableCertificate(url, options.tls);

    const target = new URL(uri);
    const cancel = new AbortController();
    const asked = import('./sse-request.js').then(({ requestSse }) =>
        requestSse(target, sent, options, cancel.signal),
    );

    return {
        resumedAfter: resumedAfterOf(lastEventId),
        response: asked.then(({ response }) => response),
        hangUp: async () => {
            cancel.abort();

            // A request that could not be made has no socket to take down.
            const made = await asked.catch(() => undefined);

            await made?.client.destroy();
        },
    };
}
