import { success, type Result } from '@mandor/ipc';
import { withSendDefaults, type SendableBody } from '@mandor/schema';
import type {
    CookiePort,
    CrossOriginGuard,
    SyncRequest,
    SyncResponse,
} from '@mandor/transport-sync';

import type { HttpSendRequest } from './http-send.js';
import type { OAuthAccess } from '../auth/oauth/token-for.js';
import type { DialNetwork, NetworkFor } from '../network/network-for.js';
import { cookieText } from '../cookies/cookie-bytes.js';
import type { EnvironmentPlace } from '../environment/environment-scope.js';
import { SPILL_BYTES } from './body-limits.js';
import type { BodyHold } from './body-holds.js';
import { diskBodySpill } from './disk-body-spill.js';
import { livePortOf, type LiveAnswer } from './live-answer.js';
import type { GuardedRequest, SendGuard } from './guarded-resolution.js';
import { requestBodyBytes } from './request-body-bytes.js';
import { resolveRequest } from './resolve-request.js';
import type { SentRequest } from './send-event.js';
import type { SyncTransport } from './sync-transport.js';
import type { Unfilled } from './unfilled-names.js';

/** What dispatching needs of whoever sends: where the request is resolved and how it reaches the network. */
export type DispatchContext = {
    place: EnvironmentPlace;
    networkFor: NetworkFor;
    /** The transport of Request: the app and the CLI hand it in, runner never loads it. */
    transport: SyncTransport;
    /** Where an OAuth2 token is kept, and how a person signs in, where one can. */
    oauth: OAuthAccess;
    /** The jar of the environment: asked on every hop. Absent, the send carries no cookie but its own. */
    cookies?: CookiePort | undefined;
    /** Told what is about to leave, before it does, so a send that fails still knows what it was. */
    onSent?: ((sent: SentRequest) => void) | undefined;
    /** Keeps what the send spills from removal until its entry names it. Absent, nobody will. */
    hold?: BodyHold | undefined;
    /** The root whose store keeps what the send spills; that of the origin when absent. */
    bodiesRoot?: string | undefined;
    /** The scripts a send of the person ran. Absent: a question of the app, which runs none. */
    guard?: SendGuard | undefined;
    /** Told what the guard left the send with once it is resolved: what it withheld, and why. */
    onGuarded?: ((guarded: GuardedRequest | undefined) => void) | undefined;
    /** Told the names the request left written for want of a value. */
    onUnfilled?: ((unfilled: Unfilled) => void) | undefined;
    /** Hears an answer of events while it arrives. */
    live?: LiveAnswer | undefined;
};

/** What a caller that is not a send changes of how the answer is held; each one is optional. */
export type DispatchOverrides = {
    /** Where a response body stops being held in memory and goes to disk. */
    spillThresholdBytes?: number | undefined;
    /** The most a body may bring, decoded; the tighter of this and the request's own limit wins. */
    maxResponseBytes?: number | undefined;
};

/** The answer, the kind of body that asked for it, and the URL it was asked of, variables resolved. */
export type Dispatched = { bodyType: SendableBody['type']; response: SyncResponse; url: string };

/** The request of a window: what a send carries, without the id of the send. */
export type DispatchInput = Omit<HttpSendRequest, 'sendId'>;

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

/** The smallest of the limits that are set; none set, no limit. */
function tightest(limits: readonly (number | undefined)[]): number | undefined {
    const set = limits.filter((limit) => limit !== undefined);

    return set.length === 0 ? undefined : Math.min(...set);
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

/**
 * Takes the request a window shows from its variables to the wire: resolves it against the
 * environment, builds the body, finds how the url reaches the network, sends. A send and a
 * question the app asks on the user's behalf, such as a server's schema, go the same way and so
 * are allowed in by the same rules.
 */
export async function dispatchItem(
    context: DispatchContext,
    input: DispatchInput,
    overrides: DispatchOverrides,
    signal: AbortSignal,
): Promise<Result<Dispatched>> {
    const resolved = await resolveRequest(context.place, input, {
        signal,
        networkFor: context.networkFor,
        oauth: context.oauth,
        guard: context.guard,
        onUnfilled: context.onUnfilled,
    });

    if (!resolved.ok) {
        return resolved;
    }

    const { body, cookieJar, headers, signing, guarded, ...rest } = resolved.value;

    context.onGuarded?.(guarded);

    const { method } = rest;
    // A request that leaves the jar out neither sends its cookies nor keeps the answer's.
    const cookies = cookieJar ? context.cookies : undefined;

    // The lines the body implies, then the defaults the send lays down itself, ride beside what
    // the user wrote, each only where nothing earlier named it; the history shows them, because
    // they are part of what leaves.
    const { workspaceId, itemPath } = input;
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
            maxResponseBytes: tightest([rest.maxResponseBytes, overrides.maxResponseBytes]),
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
