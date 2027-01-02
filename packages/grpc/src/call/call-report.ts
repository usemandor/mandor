import type { MetadataEntry } from '../metadata/metadata-entry.js';

/** Why a call never got to talk to its server. */
export type ConnectFailure =
    | 'unresolved'
    | 'refused'
    | 'connect-timeout'
    | 'proxy'
    /** The proxy answered 407: it wants to know who is asking. */
    | 'proxy-auth'
    | 'untrusted-certificate'
    /** The server turned down the certificate of this end. */
    | 'client-certificate'
    /** The server wants a certificate of this end, and got none. */
    | 'client-certificate-required'
    /** No version or cipher of TLS in common, or a server of TLS 1.2 that wants a certificate. */
    | 'tls-mismatch'
    /** The versions this end allows leave none: the lowest is above the highest. */
    | 'tls-versions'
    | 'server-without-tls'
    /** The line was cut in the middle of the TLS handshake. */
    | 'tls-cut'
    | 'no-http2'
    /** It took the connection and hung up without a word of HTTP/2. */
    | 'unanswered'
    | 'unreachable';

export type StatusDetail = unknown;

export type CallEnd = {
    kind: 'end';
    code: number;
    name: string;
    message: string;
    trailers: readonly MetadataEntry[];
    /** `grpc-status-details-bin` opened, each as an `Any`. */
    details: readonly StatusDetail[];
    /** Whether the server sent this status, or this end made it up from what happened. */
    source: 'server' | 'client';
    /** What answered, when it was not gRPC. */
    http?: { status: number; contentType: string | undefined } | undefined;
    failure?: ConnectFailure | undefined;
    /**
     * The server answered OK with another count of messages than the one its method answers with.
     * The status is this end's, and the answer is still the server's.
     */
    miscounted?: boolean | undefined;
    /**
     * The call was on its way and its stream or its connection went, with no status of the server
     * and nobody here asking: what it did is unknown.
     */
    cut?: boolean | undefined;
};

export type CallReport =
    | { kind: 'metadata'; metadata: readonly MetadataEntry[] }
    /** The message of that `send` was handed to the connection. */
    | { kind: 'sent'; index: number }
    /** It was not: the call ended first. */
    | { kind: 'unsent'; index: number }
    | { kind: 'message'; size: number; json: unknown }
    /** A message arrived that the contract cannot read. */
    | { kind: 'unreadable'; size: number; base64: string; reason: string }
    | CallEnd;
