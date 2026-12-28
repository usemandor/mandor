import type { SyncRequest } from '../request/sync-request.js';
import { errorMessageOf } from './error-message-of.js';
import { codeOf } from './error-reason-of.js';
import { SyncSendError } from './sync-send-error.js';
import type { SyncSendReason } from './sync-send-reason.js';

const DEFAULT_PORTS: Record<string, string> = {
    'http:': '80',
    'https:': '443',
    'socks5:': '1080',
    'socks5h:': '1080',
};

/** What undici says when the proxy wants to know who is asking, or did not take the answer. */
const ASKS_WHO =
    /^Proxy (?:response \(407\)|Authentication Required \(407\))|^Username and password required/u;

const REFUSED_CODES = new Set(['UND_ERR_SOCKS5_AUTH_REJECTED', 'UND_ERR_SOCKS5_AUTH_FAILED']);

/** Every dial leaves for the proxy: a connection that could not be made is one to it. */
const DIAL_CODES = new Set([
    'ECONNREFUSED',
    'ENOTFOUND',
    'EAI_AGAIN',
    'EHOSTUNREACH',
    'ENETUNREACH',
    'ENETDOWN',
    'ETIMEDOUT',
    'EADDRNOTAVAIL',
]);

/**
 * What undici says of a tunnel the proxy would not open, and the codes of its own proxy errors.
 * Its `UND_ERR_PRX_TLS` is left out: it wraps the certificate of the server.
 */
const TUNNEL_REFUSED = /^Proxy response \(\d+\)/u;
const PROXY_CODE = /^UND_ERR_(?:PRX_CONN|SOCKS5)/u;

/** A forwarded request has the proxy for its only peer: a connection cut is cut by it. */
const CUT_CODES = new Set(['ECONNRESET', 'ECONNABORTED', 'EPIPE', 'ECANCELED', 'UND_ERR_SOCKET']);

type Seen = {
    words: string;
    code: string;
    /** Whether the proxy forwards the request instead of tunnelling it. */
    forwarded: boolean;
    /** Whether what answered before the request went out was no HTTP. */
    garbled: boolean;
    named: boolean;
};

type Rule = [(seen: Seen) => boolean, (seen: Seen) => SyncSendReason];

const RULES: readonly Rule[] = [
    [
        ({ words, code }) => ASKS_WHO.test(words) || REFUSED_CODES.has(code),
        ({ named }) => (named ? 'proxy-refused' : 'proxy-auth'),
    ],
    [
        ({ words, code }) =>
            TUNNEL_REFUSED.test(words) || PROXY_CODE.test(code) || DIAL_CODES.has(code),
        () => 'proxy-failed',
    ],
    [({ forwarded, code }) => forwarded && CUT_CODES.has(code), () => 'proxy-cut'],
    [({ garbled }) => garbled, () => 'proxy-failed'],
];

/** The hop that failed: where it was going, and whether its request had gone out. */
type Hop = Pick<SyncRequest, 'url'> & { started: boolean };

function seenOf(error: unknown, proxy: URL, { url, started }: Hop): Seen {
    const parsed = error instanceof Error && error.name === 'HTTPParserError';

    return {
        words: errorMessageOf(error),
        code: codeOf(error) ?? '',
        forwarded: proxy.protocol.startsWith('http') && url.startsWith('http:'),
        garbled: parsed && !started,
        named: proxy.username !== '',
    };
}

/**
 * The failure of a hop that the proxy is to blame for, told with its host and port, never with who
 * it is for. Anything else, a cancel or a clock included, is not the proxy's and comes back as
 * nothing.
 */
export function proxyFailureOf(
    error: unknown,
    { proxy: written, url }: Pick<SyncRequest, 'proxy' | 'url'>,
    started: boolean,
): SyncSendError | undefined {
    if (written === undefined || error instanceof SyncSendError) {
        return undefined;
    }

    const proxy = new URL(written.url);
    const seen = seenOf(error, proxy, { url, started });
    const rule = RULES.find(([matches]) => matches(seen));

    if (rule === undefined) {
        return undefined;
    }

    const port = proxy.port === '' ? (DEFAULT_PORTS[proxy.protocol] ?? '') : proxy.port;

    return new SyncSendError(rule[1](seen), `proxy ${proxy.hostname}:${port}: ${seen.words}`);
}
