import http from 'node:http';
import { Readable } from 'node:stream';
import type { Dispatcher } from 'undici';

import type { ReadBodyOutcome } from '../body/read-body.js';
import type { LiveHead } from '../live/live-port.js';
import type { ConnectionPhases } from '../timing/connection-phases.js';
import type { SyncRequest } from '../request/sync-request.js';
import type { SyncResponse } from '../response/sync-response.js';
import { headersForUrl } from '../url/url-authorization.js';
import { headSizesOf } from './head-sizes.js';
import type { RawResponseHandler } from './response-handler.js';

/** Every `content-encoding` value of the response, split and in order; the reader refuses unknown ones. */
export function encodingsOf(headers: readonly (readonly [string, string])[]): string[] {
    return headers
        .filter(([name]) => name.toLowerCase() === 'content-encoding')
        .flatMap(([, value]) => value.split(','))
        .map((encoding) => encoding.trim())
        .filter((encoding) => encoding !== '');
}

/** The version the connection agreed on through ALPN. No agreement is HTTP/1.1. */
const HTTP_VERSION_OF_ALPN: ReadonlyMap<string | null, SyncResponse['httpVersion']> = new Map([
    ['h2', '2'],
]);

/** What a response reads of the request it answers: its head and body, and whether a proxy carried it. */
export type AnsweredRequest = Pick<SyncRequest, 'body' | 'headers' | 'method' | 'proxy' | 'url'>;

/** The head of a hop as its response tells it; the total is of the whole send, not known here. */
export function headOf(
    handler: RawResponseHandler,
    phases: ConnectionPhases,
    request: AnsweredRequest,
): LiveHead {
    const { status, headers } = handler.head;
    const raw = handler.head.statusText;

    const head = {
        status,
        statusText: raw === '' ? (http.STATUS_CODES[status] ?? '') : raw,
        httpVersion: HTTP_VERSION_OF_ALPN.get(phases.alpnProtocol) ?? '1.1',
        headers,
        timings: {
            dnsMs: phases.dnsMs,
            connectMs: phases.connectMs,
            tlsMs: phases.tlsMs,
            firstByteMs: Math.max(0, phases.firstByteAt - phases.lastPhaseEndAt),
            totalMs: 0,
            viaProxy: request.proxy !== undefined,
        },
    };

    return { ...head, sizes: headSizesOf(request, head) };
}

export function responseOf(
    handler: RawResponseHandler,
    phases: ConnectionPhases,
    body: ReadBodyOutcome,
    request: AnsweredRequest,
): SyncResponse {
    const { sizes, ...head } = headOf(handler, phases, request);

    return {
        ...head,
        body: body.body,
        sizes: { ...body.sizes, ...sizes },
        redirects: [],
        ...(phases.network === null ? {} : { network: phases.network }),
    };
}

/**
 * The request head and body undici sends, or nothing when the request carries no body. Undici's
 * own waits for the head and between body chunks are off: at five minutes by default, they would
 * cut a request its own timeout lets run longer, and that timeout already bounds the send.
 */
export function dispatchOptionsOf(
    request: Pick<SyncRequest, 'body' | 'headers' | 'method'>,
    url: URL,
): Dispatcher.DispatchOptions {
    const headers = headersForUrl(request.headers, url);

    return {
        origin: url.origin,
        path: `${url.pathname}${url.search}`,
        method: request.method,
        headersTimeout: 0,
        bodyTimeout: 0,
        ...writtenOf(request.body, headers),
    };
}

type Headers = readonly (readonly [string, string])[];

/** The head and the body as undici takes them. */
function writtenOf(
    body: SyncRequest['body'],
    headers: Headers,
): Pick<Dispatcher.DispatchOptions, 'body' | 'headers'> {
    if (body === undefined) {
        return { headers: flat(headers) };
    }

    if (body instanceof Uint8Array) {
        return { headers: flat(headers), body };
    }

    // Read while it is written. A stream says no length, so the head says it.
    return {
        headers: flat(withLength(headers, body.byteLength)),
        body: Readable.from(body.chunks(), { objectMode: false }),
    };
}

function flat(headers: Headers): string[] {
    return headers.map(([name, value]) => [name, value]).flat();
}

function withLength(headers: Headers, bytes: number): Headers {
    const written = headers.some(([name]) => name.toLowerCase() === 'content-length');

    return written ? headers : [...headers, ['content-length', String(bytes)] as const];
}
