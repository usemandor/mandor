import { EventTooLargeError } from '@mandor/event-stream';

import { ClientCertError } from './client-cert-error.js';
import { errorChainOf, fieldOf } from './error-chain.js';
import { handshakeBreakOf, type HandshakeBreak } from './hear-handshake.js';
import { GraphqlRefusedError } from '../graphql/graphql-refused-error.js';
import { GrpcDownError } from '../grpc/grpc-down-error.js';
import { GrpcOpenError } from '../grpc/grpc-open-error.js';
import { KeepaliveExpiredError } from './keepalive-expired-error.js';
import { MqttError } from '../mqtt/mqtt-error.js';
import { ProxyDialError } from './proxy-dial-error.js';
import { RedirectedError } from './redirected-error.js';
import { RenewalError } from './renewal-error.js';
import { SseRefusedError } from '../sse/sse-refused-error.js';
import { SseUnreadableError } from '../sse/sse-unreadable-error.js';
import { StompProtocolError } from '../stomp/stomp-protocol-error.js';
import { StompRefusedError } from '../stomp/stomp-refused-error.js';

/**
 * Why a socket could not open. The list is closed: the window puts each reason in words of its
 * own, and what the libraries raised stays behind for the log.
 */
export type SocketFailureReason =
    // What renewing a request can fail for: the token, the script, or the way there.
    | RenewalError['reason']
    | HandshakeBreak
    | 'dns'
    | 'tls-plain'
    | 'tls-client-required'
    | 'tls-versions'
    | 'tls-mismatch'
    | 'tls-authority'
    // The line was cut while TLS was still greeting: the port may speak none.
    | 'tls-cut'
    | 'tls-client-cert'
    | 'tls-passphrase'
    | 'proxy-auth'
    | 'proxy-refused'
    | 'proxy-failed'
    | 'rejected'
    // The other side hung up before the connection was open; a live one that drops says nothing.
    | 'closed'
    | 'keepalive'
    | 'too-large'
    | 'protocol'
    | 'foreign'
    // The line closed while the greeting of the protocol was still owed.
    | 'unanswered'
    // The broker speaks MQTT, and not the version it was greeted with.
    | 'mqtt-version'
    | 'no-content'
    | 'not-stream'
    | 'unreadable'
    | 'redirected'
    | 'unauthorized';

/** The system codes the network layer raises, each with its reason. A map: the key is not ours. */
const REASON_OF_CODE = new Map<string, SocketFailureReason>([
    ['ENOTFOUND', 'dns'],
    ['EAI_AGAIN', 'dns'],
    ['ECONNREFUSED', 'refused'],
    // No route to the address: the connection was never taken, the way a refusal is.
    ['EHOSTUNREACH', 'refused'],
    ['ENETUNREACH', 'refused'],
    ['ENETDOWN', 'refused'],
    ['EADDRNOTAVAIL', 'refused'],
    // The line was taken and then cut, by a reset or by a write to who had already left.
    ['ECONNRESET', 'closed'],
    ['ECONNABORTED', 'closed'],
    ['EPIPE', 'closed'],
    // The same, as undici says it.
    ['UND_ERR_SOCKET', 'closed'],
    // What answers a request is no HTTP at all.
    ['HPE_INVALID_CONSTANT', 'foreign'],
    // TLS against a port that speaks none: Node fails the write of the handshake with this.
    ['EPROTO', 'tls'],
    ['ETIMEDOUT', 'timeout'],
    // The handshake failed for a cause the person can act on. The same table as a send's: a
    // transport imports no other package, so each names the codes for itself. Node carries OpenSSL
    // and Electron carries BoringSSL, which names some of them its own way.
    // jscpd:ignore-start
    ['ERR_SSL_WRONG_VERSION_NUMBER', 'tls-plain'],
    ['ERR_SSL_PACKET_LENGTH_TOO_LONG', 'tls-plain'],
    ['ERR_SSL_DATA_LENGTH_TOO_LONG', 'tls-plain'],
    ['ERR_SSL_ENCRYPTED_LENGTH_TOO_LONG', 'tls-plain'],
    ['ERR_SSL_TLSV13_ALERT_CERTIFICATE_REQUIRED', 'tls-client-required'],
    ['ERR_SSL_TLSV1_ALERT_CERTIFICATE_REQUIRED', 'tls-client-required'],
    ['ERR_SSL_NO_PROTOCOLS_AVAILABLE', 'tls-versions'],
    ['ERR_SSL_NO_SUPPORTED_VERSIONS_ENABLED', 'tls-versions'],
    ['ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION', 'tls-mismatch'],
    ['ERR_SSL_SSL/TLS_ALERT_HANDSHAKE_FAILURE', 'tls-mismatch'],
    ['ERR_SSL_SSLV3_ALERT_HANDSHAKE_FAILURE', 'tls-mismatch'],
    ['ERR_SSL_UNSUPPORTED_PROTOCOL', 'tls-mismatch'],
    ['UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'tls-authority'],
    ['SELF_SIGNED_CERT_IN_CHAIN', 'tls-authority'],
    ['DEPTH_ZERO_SELF_SIGNED_CERT', 'tls-authority'],
    ['UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'tls-authority'],
    // jscpd:ignore-end
    // `ws` raises this for a message past the limit of the connection, then closes with 1009.
    ['WS_ERR_UNSUPPORTED_MESSAGE_LENGTH', 'too-large'],
    // What the Socket.IO engine says of a packet it cannot read: whoever answers speaks another
    // thing.
    ['parser error', 'foreign'],
]);

/** The rest of what `ws` raises for a frame: it broke the protocol. */
const FRAME_CODE = 'WS_ERR_';

/** Every certificate and handshake code of OpenSSL and of Node's TLS names one of these. */
const TLS_CODE = /CERT|TLS|SSL|VERIFY/u;

/**
 * A SOCKS proxy raises its errors with no code: what its socket failed with is only written in
 * the message, the way Node words it.
 */
const CODE_IN_MESSAGE = /^(?:connect|getaddrinfo) (E[A-Z_]+)\b/u;

/**
 * What the libraries say when no code does: ws on its handshake, Socket.IO on its own, and the
 * SOCKS client about its proxy.
 */
const REASON_OF_MESSAGE: readonly (readonly [RegExp, SocketFailureReason])[] = [
    [/^Opening handshake has timed out$/u, 'timeout'],
    [/^timeout$/u, 'timeout'],
    [/^Unexpected server response: \d+$/u, 'rejected'],
    [/^Proxy connection timed out$/u, 'timeout'],
    [/^Socks[45] [Pp]roxy rejected connection/u, 'refused'],
    [/^Socks5 Authentication failed$/u, 'rejected'],
    // A server that negotiates an extension its own way breaks the handshake of the protocol.
    [/Sec-WebSocket-Extensions header|an extension that was not requested$/u, 'protocol'],
    [/^It seems you are trying to reach a Socket\.IO server in v2\.x/u, 'foreign'],
];

/** The reason the first error in the chain names. */
export function socketFailureReasonOf(error: unknown): SocketFailureReason {
    for (const each of errorChainOf(error)) {
        const reason = reasonOf(each);

        if (reason !== undefined) {
            return reason;
        }
    }

    return 'unknown';
}

function reasonOf(value: unknown): SocketFailureReason | undefined {
    if (value instanceof KeepaliveExpiredError) {
        return 'keepalive';
    }

    return handshakeBreakOf(value) ?? ownReasonOf(value) ?? reasonOfOthers(value);
}

/** The failures this package raises that carry their own reason. */
const REASONED = [
    ClientCertError,
    GraphqlRefusedError,
    GrpcDownError,
    GrpcOpenError,
    RenewalError,
    ProxyDialError,
    MqttError,
    RedirectedError,
    SseRefusedError,
    SseUnreadableError,
    StompProtocolError,
    StompRefusedError,
    EventTooLargeError,
] as const;

/** Whether this package raised it: its words are then ours, and no server's. */
export function isReasoned(value: unknown): value is InstanceType<(typeof REASONED)[number]> {
    return REASONED.some((raised) => value instanceof raised);
}

/** The reason of a failure this package raised, which carries it. */
function ownReasonOf(value: unknown): SocketFailureReason | undefined {
    return isReasoned(value) ? value.reason : undefined;
}

function reasonOfOthers(value: unknown): SocketFailureReason | undefined {
    // A polling request that got an answer: the server spoke HTTP and said no.
    if (typeof value === 'number') {
        return value >= 400 ? 'rejected' : undefined;
    }

    // Socket.IO raises the refusal of a namespace with the server's own words and its `data`.
    if (isRefusal(value)) {
        return 'rejected';
    }

    return reasonOfRaised(value);
}

/**
 * Whether a server turned this down and left its `data` with it. The parsers of Node and of undici
 * keep the bytes they could not read under that name too.
 */
export function isRefusal(value: unknown): value is object {
    return (
        typeof value === 'object' &&
        value !== null &&
        Object.hasOwn(value, 'data') &&
        !isUnparsed(value)
    );
}

function isUnparsed(value: unknown): boolean {
    const code = fieldOf(value, 'code');

    return (
        fieldOf(value, 'name') === PARSER_ERROR ||
        (typeof code === 'string' && code.startsWith('HPE_'))
    );
}

/** What the words and the code an error was raised with name. */
function reasonOfRaised(value: unknown): SocketFailureReason | undefined {
    const message = fieldOf(value, 'message');
    const coded = tellingReasonOf(message) ?? reasonOfCode(fieldOf(value, 'code'));

    return coded ?? reasonOfParser(value) ?? reasonOfMessage(message);
}

/** undici raises what it cannot read of an answer with no code to tell it by. */
const PARSER_ERROR = 'HTTPParserError';

function reasonOfParser(value: unknown): SocketFailureReason | undefined {
    return fieldOf(value, 'name') === PARSER_ERROR ? 'foreign' : undefined;
}

/** Words that say more than the code they come with: they are asked first. */
const TELLING_WORDS: readonly (readonly [RegExp, SocketFailureReason])[] = [
    // A handshake that fails while the request waits to be written reaches the write as `EPROTO`,
    // with the words of OpenSSL or, in Electron, with the constants of BoringSSL.
    [/wrong.version.number|(?:packet|data|encrypted).length.too.long/iu, 'tls-plain'],
    [/alert.certificate.required/iu, 'tls-client-required'],
    [/alert.(?:handshake.failure|protocol.version)|unsupported.protocol/iu, 'tls-mismatch'],
    // What a server says of a certificate is about the one this end showed.
    [/alert.(?:bad.certificate|certificate.unknown|unknown.ca)/iu, 'tls-client-cert'],
    // Node's `ECONNRESET` of a line cut before TLS was up.
    [
        /^Client network socket disconnected before secure TLS connection was established$/u,
        'tls-cut',
    ],
];

function tellingReasonOf(message: unknown): SocketFailureReason | undefined {
    if (typeof message !== 'string') {
        return undefined;
    }

    return TELLING_WORDS.find(([pattern]) => pattern.test(message))?.[1];
}

function reasonOfCode(code: unknown): SocketFailureReason | undefined {
    if (typeof code !== 'string') {
        return undefined;
    }

    return REASON_OF_CODE.get(code) ?? reasonOfFamily(code);
}

/** A code of the frames of `ws`, or of a certificate, which are too many to list. */
function reasonOfFamily(code: string): SocketFailureReason | undefined {
    if (code.startsWith(FRAME_CODE)) {
        return 'protocol';
    }

    return TLS_CODE.test(code) ? 'tls' : undefined;
}

function reasonOfMessage(message: unknown): SocketFailureReason | undefined {
    if (typeof message !== 'string') {
        return undefined;
    }

    return (
        reasonOfCode(CODE_IN_MESSAGE.exec(message)?.[1]) ??
        REASON_OF_MESSAGE.find(([pattern]) => pattern.test(message))?.[1]
    );
}
