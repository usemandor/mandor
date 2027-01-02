import type { CallEnd, ConnectFailure } from '@mandor/grpc';
import type { ErrorCode } from '@mandor/ipc';

const CODE_OF_CONNECT: Record<ConnectFailure, ErrorCode> = {
    unresolved: 'request-unreachable',
    refused: 'request-unreachable',
    unreachable: 'request-unreachable',
    'connect-timeout': 'request-timeout',
    proxy: 'network-proxy-failed',
    'proxy-auth': 'network-proxy-auth',
    'untrusted-certificate': 'network-tls-authority',
    'client-certificate': 'network-tls-client-cert',
    'client-certificate-required': 'network-tls-client-required',
    'tls-mismatch': 'network-tls-mismatch',
    'tls-versions': 'network-tls-version-range',
    'server-without-tls': 'network-tls-plain',
    'tls-cut': 'network-tls-cut',
    'no-http2': 'request-not-grpc',
    unanswered: 'grpc-unanswered',
};

/** The statuses this end makes up: cancelled, out of time, too big. */
const CODE_OF_STATUS: Readonly<Record<number, ErrorCode>> = {
    1: 'request-aborted',
    4: 'request-timeout',
    8: 'request-too-large',
};

/** A refusal and what says it. */
export type EndFailure = { code: ErrorCode; message: string };

/** A call cut before any answer may have done its work: a method does not say whether it writes. */
function codeOf({ code, failure, cut }: CallEnd, arrived: boolean): ErrorCode {
    if (failure !== undefined) {
        return CODE_OF_CONNECT[failure];
    }

    if (cut === true) {
        return arrived ? 'request-closed' : 'request-closed-unsure';
    }

    return CODE_OF_STATUS[code] ?? (arrived ? 'request-closed' : 'request-failed');
}

/**
 * The refusal a call that ended without the server's own status comes to; none when the server
 * said it, which is an answer whatever the status. One whose OK did not bring the one message of
 * the method answered too.
 */
export function endFailureOf(end: CallEnd, arrived: boolean): EndFailure | undefined {
    if (end.source === 'server' || end.miscounted === true) {
        return undefined;
    }

    const { http, name, message } = end;

    if (http !== undefined) {
        const type = http.contentType ?? '';

        return { code: 'request-not-grpc', message: `HTTP ${String(http.status)} ${type}`.trim() };
    }

    return { code: codeOf(end, arrived), message: `${name}: ${message}` };
}
