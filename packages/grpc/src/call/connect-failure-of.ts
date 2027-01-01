import { opensslWords } from '../network/openssl-words.js';
import type { WireRecord } from '../wire/wire-record.js';

import type { ConnectFailure } from './call-report.js';

/** What the library says of a connection that failed, and what that means. First match wins. */
const CAUSES: readonly [RegExp, ConnectFailure][] = [
    [/ENOTFOUND|EAI_AGAIN|Name resolution failed/i, 'unresolved'],
    [/ECONNREFUSED/, 'refused'],
    [
        /certificate required|alert number 116|alert bad certificate|unknown ca/i,
        'client-certificate',
    ],
    [
        /self-signed|self signed|unable to (verify|get)|certificate has|altnames|CERT_/i,
        'untrusted-certificate',
    ],
    [/wrong version number|(?:packet|data|encrypted) length too long/i, 'server-without-tls'],
    [/before secure TLS connection was established/, 'tls-cut'],
    // The server speaks TLS and has no HTTP/2 to offer over it.
    [/no application protocol/i, 'no-http2'],
];

/** How a line that did get connected ends when what is there takes no HTTP/2. */
const BEFORE_HTTP2 = /Failed to connect|Protocol error|ECONNRESET|EPIPE|ECONNABORTED/;

/** The status UNAVAILABLE: the one a call that found no way to its server ends with. */
const UNAVAILABLE = 14;

const AUTHENTICATION_REQUIRED = 407;

export function connectFailureOf(
    record: WireRecord,
    code: number,
    details: string,
    proxied: boolean,
): ConnectFailure | undefined {
    // The library gives no words at all to some ends; none of those is this one.
    if (code !== UNAVAILABLE) {
        return undefined;
    }

    const words = opensslWords(details);
    const cause = CAUSES.find(([pattern]) => pattern.test(words));

    // It had a connection, so it was not for want of one. A refused client certificate is the
    // exception: it may only show once the stream is already open.
    if (record.streamed && cause === undefined) {
        return undefined;
    }

    if (proxied && record.dial.proxyStatus !== 200) {
        return record.dial.proxyStatus === AUTHENTICATION_REQUIRED ? 'proxy-auth' : 'proxy';
    }

    if (cause !== undefined) {
        return cause[1];
    }

    // Connected, and then closed or reset before any HTTP/2, which is what a TLS port does to a
    // plain connection, or answered by something that does not speak it.
    const noHttp2 = record.dial.connected && BEFORE_HTTP2.test(details);

    return noHttp2 ? 'no-http2' : 'unreachable';
}
