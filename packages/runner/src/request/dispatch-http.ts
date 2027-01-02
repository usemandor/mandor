import { success, type Result } from '@mandor/ipc';
import { withSendDefaults } from '@mandor/schema';
import type { CrossOriginGuard, SyncRequest, SyncResponse } from '@mandor/transport-sync';

import type { DialNetwork, NetworkFor } from '../network/network-for.js';
import { cookieText } from '../cookies/cookie-bytes.js';
import { SPILL_BYTES } from './body-limits.js';
import { diskBodySpill } from './disk-body-spill.js';
import type {
    DispatchContext,
    Dispatched,
    DispatchInput,
    DispatchOverrides,
} from './dispatch-context.js';
import type { GuardedRequest } from './guarded-resolution.js';
import { livePortOf } from './live-answer.js';
import { type HttpBody, requestBodyBytes } from './request-body-bytes.js';
import type { WireRequest } from './resolve-request.js';
import { tightest } from './tightest.js';

/**
 * The certificates of the machine beside the trust the request decides: whether to verify. A
 * network that dials insecure, as a run told so does, verifies no server whatever it says.
 */
function tlsWith(trust: SyncRequest['tls'], network: DialNetwork): SyncRequest['tls'] {
    const { ca, ...client } = network.tls;
    const authority = ca === undefined ? {} : { ca };
    const shown = Object.keys(client).length === 0 ? {} : { clientCert: client };
    const verify = trust.verify && network.insecure !== true;

    return { ...trust, verify, ...authority, ...shown };
}

/**
 * What a hop to another origin may not carry of a send a script shaped: its secret lines, a secret
 * body, and an address that spells a secret, wherever the send had it (its url too). A send no
 * script shaped follows the rules of today.
 */
function crossOriginGuardOf(guarded: GuardedRequest | undefined): CrossOriginGuard | undefined {
    if (guarded?.influenced !== true) {
        return undefined;
    }

    const { headers, bodySecret, spellings } = guarded;

    return { headers, bodySecret, spellings };
}

/**
 * How a url reaches the network under the trust the request decides. The proxy and the client
 * certificate belong to a host, so each hop of a redirect to another url asks again.
 */
function dialerOf(
    networkFor: NetworkFor,
    trust: SyncRequest['tls'],
): (url: string) => Promise<Pick<SyncRequest, 'proxy' | 'tls'>> {
    return async (url) => {
        const network = await networkFor(url);

        return { proxy: network.proxy, tls: tlsWith(trust, network) };
    };
}

/** A resolved request whose body is one HTTP carries. */
type HttpWire = Omit<WireRequest, 'body'> & { body: HttpBody };

/** Sends a resolved request of HTTP: its body as bytes, its cookies, every hop of it. */
export async function dispatchHttp(
    context: DispatchContext,
    input: DispatchInput,
    wire: HttpWire,
    { overrides, signal }: { overrides: DispatchOverrides; signal: AbortSignal },
): Promise<Result<Dispatched>> {
    const { body, cookieJar, headers, signing, guarded, ...rest } = wire;
    const { workspaceId, itemPath } = input;
    const { method } = rest;
    // A request that leaves the jar out neither sends its cookies nor keeps the answer's.
    const cookies = cookieJar ? context.cookies : undefined;

    // The lines the body implies, then the defaults the send lays down itself, ride beside what
    // the user wrote, each only where nothing earlier named it; the history shows them, because
    // they are part of what leaves.
    const files = { ...context.place.files, root: context.place.root, workspaceId, itemPath };
    const encoded = await requestBodyBytes(files, body, headers);
    const sent = { ...encoded, headers: withSendDefaults(encoded.headers) };

    // The first hop's jar cookies are part of what leaves: the history shows them as it shows the rest.
    const jarred = (await cookies?.header(rest.url)) ?? null;
    const leaving = context.transport.withCookieHeader(
        sent.headers,
        jarred === null ? null : cookieText(jarred),
    );

    // Told as it leaves: what only describes the connection is the transport's to write.
    const tell = (protocol: SyncResponse['httpVersion']): void => {
        const headers = context.transport.headersOnWire(leaving, sent.bytes, protocol);

        context.onSent?.({
            method,
            url: rest.url,
            headers: headers.map(([name, value]) => [name, value]),
            bytes: sent.bytes,
        });
    };

    tell('1.1');

    const dial = dialerOf(context.networkFor, rest.tls);
    const response = await context.transport.sendRequest(
        {
            ...rest,
            method,
            headers: sent.headers,
            body: sent.bytes,
            auth: signing,
            redirects: { ...rest.redirects, crossOriginGuard: crossOriginGuardOf(guarded) },
            cookies,
            live: livePortOf(context.live, rest.url),
            maxResponseBytes: tightest(rest.maxResponseBytes, overrides.maxResponseBytes),
            // The transport dials every hop, the first too, inside the send the cancel reaches.
            dial,
            spill: {
                thresholdBytes: overrides.spillThresholdBytes ?? SPILL_BYTES,
                open: () => diskBodySpill(context.bodiesRoot ?? context.place.root, context.hold),
            },
        },
        signal,
    );

    // Which protocol carried it is known only now, and HTTP/2 has no place for a few lines.
    if (response.httpVersion === '2') {
        tell(response.httpVersion);
    }

    return success({ bodyType: body.type, response, url: rest.url });
}
