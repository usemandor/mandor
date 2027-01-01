import { Client, interceptors, type Dispatcher } from 'undici';

import { assertSendable } from '../client/assert-sendable.js';
import { assertUsableCertificate } from '../client/assert-usable-certificate.js';
import type { WsClientOptions } from '../client/dial-options-of.js';
import { MAX_HEADER_BYTES } from '../client/prepared-agent-of.js';
import { credentialsAsHeader } from '../url/url-credentials.js';
import { sseConnectorOf } from './sse-connector.js';
import { sseHeadersOf } from './sse-headers.js';

/** One request for a stream: its answer, and the way to cut it at whatever step it is on. */
export type SseDial = {
    response: Promise<Dispatcher.ResponseData>;
    /** Settles once the socket is down. */
    hangUp: () => Promise<void>;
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
    const client = new Client(target.origin, {
        allowH2: false,
        bodyTimeout: 0,
        headersTimeout: 0,
        maxHeaderSize: MAX_HEADER_BYTES,
        connect: sseConnectorOf(options, cancel.signal),
    });
    const response = client.compose(interceptors.decompress()).request({
        method: 'GET',
        path: `${target.pathname}${target.search}`,
        headers: sent,
        responseHeaders: 'raw',
    });

    return {
        response,
        hangUp: () => {
            cancel.abort();

            return client.destroy();
        },
    };
}
