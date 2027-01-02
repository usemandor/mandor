import type { ConnectFailure } from '@mandor/grpc';

/** The reasons of `SocketFailureReason` an opening of gRPC ends with, which holds them to it. */
type GrpcOpenReason =
    | 'dns'
    | 'refused'
    | 'timeout'
    | 'proxy-failed'
    | 'proxy-auth'
    | 'tls-authority'
    | 'tls-client-cert'
    | 'tls-client-required'
    | 'tls-mismatch'
    | 'tls-versions'
    | 'tls-plain'
    | 'tls-cut'
    | 'foreign'
    | 'unanswered'
    | 'unknown';

const REASON_OF_FAILURE: Record<ConnectFailure, GrpcOpenReason> = {
    unresolved: 'dns',
    refused: 'refused',
    unreachable: 'refused',
    'connect-timeout': 'timeout',
    proxy: 'proxy-failed',
    'proxy-auth': 'proxy-auth',
    'untrusted-certificate': 'tls-authority',
    'client-certificate': 'tls-client-cert',
    'client-certificate-required': 'tls-client-required',
    'tls-mismatch': 'tls-mismatch',
    'tls-versions': 'tls-versions',
    'server-without-tls': 'tls-plain',
    'tls-cut': 'tls-cut',
    'no-http2': 'foreign',
    unanswered: 'unanswered',
};

/** A channel that never opened, and why in the reasons the window has words for. */
export class GrpcOpenError extends Error {
    readonly reason: GrpcOpenReason;

    constructor(failure: ConnectFailure | undefined, message: string) {
        super(message);
        this.name = 'GrpcOpenError';
        this.reason = failure === undefined ? 'unknown' : REASON_OF_FAILURE[failure];
    }
}
