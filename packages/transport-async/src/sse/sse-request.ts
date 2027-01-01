import { Client, interceptors, type Dispatcher } from 'undici';

import type { WsClientOptions } from '../client/dial-options-of.js';
import { MAX_HEADER_BYTES } from '../client/prepared-agent-of.js';
import { sseConnectorOf } from './sse-connector.js';

/** A stream asked for: the client that holds its one socket, and the answer to come. */
export type SseRequest = {
    client: Client;
    response: Promise<Dispatcher.ResponseData>;
};

/**
 * Asks for the stream over a socket of its own, which `cut` ends at whatever step it is on. This
 * is the file that loads `undici`: it is reached with the first stream, never as the app starts.
 */
export function requestSse(
    target: URL,
    headers: Record<string, string>,
    options: WsClientOptions,
    cut: AbortSignal,
): SseRequest {
    const client = new Client(target.origin, {
        allowH2: false,
        bodyTimeout: 0,
        headersTimeout: 0,
        maxHeaderSize: MAX_HEADER_BYTES,
        connect: sseConnectorOf(options, cut),
    });
    const response = client.compose(interceptors.decompress()).request({
        method: 'GET',
        path: `${target.pathname}${target.search}`,
        headers,
        responseHeaders: 'raw',
    });

    return { client, response };
}
