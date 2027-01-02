import type { SyncSendReason } from './sync-send-reason.js';

/**
 * Which of the two abort signals fired: the one the caller holds (`user`), the total timeout
 * the transport started (`total`), or none — the request died on its own. The distinction is
 * the difference between `aborted` and `timeout-total`, and it cannot be read off the combined
 * signal undici receives, because `AbortSignal.any` hides which arm tripped.
 */
export type AbortSource = 'user' | 'total' | 'none';

/** What each abort arm means once it fired. With none fired, the error has to say why. */
const REASON_OF_SOURCE: Record<AbortSource, SyncSendReason | undefined> = {
    user: 'aborted',
    total: 'timeout-total',
    none: undefined,
};

/** The system and undici codes the transport names, each with its reason. A map: the key is not ours. */
const REASON_OF_CODE: ReadonlyMap<string, SyncSendReason> = new Map<string, SyncSendReason>([
    ['UND_ERR_CONNECT_TIMEOUT', 'timeout-connect'],
    ['ENOTFOUND', 'dns'],
    ['EAI_AGAIN', 'dns'],
    ['ECONNREFUSED', 'refused'],
    ['UND_ERR_ABORTED', 'aborted'],
    ['UND_ERR_HEADERS_TIMEOUT', 'timeout-total'],
    ['UND_ERR_BODY_TIMEOUT', 'timeout-total'],
    // The route to the address is missing, or the system gave up on the handshake.
    ['EHOSTUNREACH', 'unreachable'],
    ['ENETUNREACH', 'unreachable'],
    ['ENETDOWN', 'unreachable'],
    ['ETIMEDOUT', 'unreachable'],
    ['EADDRNOTAVAIL', 'unreachable'],
    // The connection was up and the other side ended it before the answer came whole.
    ['ECONNRESET', 'closed'],
    ['ECONNABORTED', 'closed'],
    ['EPIPE', 'closed'],
    // What Windows calls a write that was under way when the connection was cut.
    ['ECANCELED', 'closed'],
    ['UND_ERR_SOCKET', 'closed'],
    ['UND_ERR_CLOSED', 'closed'],
    // An h2 server that resets the stream or ends the session cuts the answer the same way.
    ['ERR_HTTP2_STREAM_ERROR', 'closed'],
    ['ERR_HTTP2_SESSION_ERROR', 'closed'],
    ['ERR_HTTP2_ERROR', 'closed'],
    ['UND_ERR_RES_CONTENT_LENGTH_MISMATCH', 'closed'],
    // The answer came and HTTP cannot make it out.
    ['UND_ERR_HEADERS_OVERFLOW', 'unreadable'],
    // Undici refuses to write the request: a header or a method HTTP does not let through.
    ['UND_ERR_INVALID_ARG', 'invalid'],
    ['UND_ERR_NOT_SUPPORTED', 'invalid'],
    ['ERR_HTTP_VERSION_REFUSED', 'http-version'],
    // A server that speaks ALPN and shares no protocol with the offer ends the handshake so.
    ['ERR_SSL_TLSV1_ALERT_NO_APPLICATION_PROTOCOL', 'http-version'],
    // The handshake failed for a cause the person can act on. Node carries OpenSSL and Electron
    // carries BoringSSL, which names some of them its own way.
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
    // What a server says of a certificate is about the one this end showed.
    ['ERR_SSL_TLSV1_ALERT_UNKNOWN_CA', 'tls-client-cert'],
    ['ERR_SSL_SSL/TLS_ALERT_BAD_CERTIFICATE', 'tls-client-cert'],
    ['ERR_SSL_SSLV3_ALERT_BAD_CERTIFICATE', 'tls-client-cert'],
    ['ERR_SSL_SSL/TLS_ALERT_CERTIFICATE_UNKNOWN', 'tls-client-cert'],
    ['ERR_SSL_SSLV3_ALERT_CERTIFICATE_UNKNOWN', 'tls-client-cert'],
    ['UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'tls-authority'],
    ['SELF_SIGNED_CERT_IN_CHAIN', 'tls-authority'],
    ['DEPTH_ZERO_SELF_SIGNED_CERT', 'tls-authority'],
    ['UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'tls-authority'],
]);

/** The text `code` an error carries, when it carries one. */
function codeIn(value: unknown): string | undefined {
    const code: unknown = value instanceof Error && 'code' in value ? value.code : undefined;

    return typeof code === 'string' ? code : undefined;
}

/**
 * The system or undici code, following undici's habit of wrapping the real error in `cause`
 * and Node's of failing a name with several addresses with one aggregate of every attempt.
 */
export function codeOf(error: unknown): string | undefined {
    const firstAttempt: unknown = error instanceof AggregateError ? error.errors[0] : undefined;

    return (
        codeIn(error) ??
        codeIn(error instanceof Error ? error.cause : undefined) ??
        codeIn(firstAttempt)
    );
}

/** A stream that ends with no error of its own reaches here as undici's words alone. */
const CUT_STREAM = 'HTTP/2: stream ';

function namesTls(code: string | undefined, message: string): boolean {
    // `SSL` is a plain port answering https; `VERIFY` a chain no authority vouches for.
    return (
        (code !== undefined && /CERT|TLS|SSL|VERIFY/.test(code)) ||
        /certificate|tls\/ssl/i.test(message)
    );
}

/** What the parser of undici says when the connection ends in the middle of an answer. */
const CUT_ANSWER = 'Invalid EOF state';

/** What Node says, as `ECONNRESET`, of a line cut before TLS was up. */
const CUT_GREETING = 'before secure TLS connection was established';

/** The parser names its refusals by class alone: an answer cut short, or one that is no HTTP. */
function parsedReasonOf(error: unknown): SyncSendReason | undefined {
    if (!(error instanceof Error) || error.name !== 'HTTPParserError') {
        return undefined;
    }

    return error.message.includes(CUT_ANSWER) ? 'closed' : 'unreadable';
}

function reasonOfError(error: unknown): SyncSendReason {
    const code = codeOf(error);
    const mapped = code === undefined ? undefined : REASON_OF_CODE.get(code);
    const message = error instanceof Error ? error.message : String(error);

    if (message.includes(CUT_GREETING)) {
        return 'tls-cut';
    }

    const named = mapped ?? parsedReasonOf(error);

    if (named !== undefined) {
        return named;
    }

    if (message.startsWith(CUT_STREAM)) {
        return 'closed';
    }

    if (namesTls(code, message)) {
        return 'tls';
    }

    return 'unknown';
}

/** Why a request died without a response: the abort that fired, or what the error names. */
export function errorReasonOf(error: unknown, source: AbortSource): SyncSendReason {
    return REASON_OF_SOURCE[source] ?? reasonOfError(error);
}
