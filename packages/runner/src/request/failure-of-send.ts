import { GraphqlPayloadError } from '@mandor/graphql';
import { failure, type Err, type ErrorCode, type SendResult } from '@mandor/ipc';
import type { SyncSendReason } from '@mandor/transport-sync';

import { failureOfRun } from '../failure/failure-of-run.js';
import type { CutAnswer } from '../grpc/cut-answer.js';
import { GrpcSendError } from '../grpc/grpc-send-error.js';
import { RepoFileError } from './repo-file-error.js';
import { typedResponseOf } from './response-of.js';
import type { SyncTransport } from './sync-transport.js';

const CODE_OF_REASON: Record<SyncSendReason, ErrorCode> = {
    aborted: 'request-aborted',
    'timeout-connect': 'request-timeout',
    'timeout-total': 'request-timeout',
    tls: 'request-tls',
    'tls-plain': 'network-tls-plain',
    'tls-cut': 'network-tls-cut',
    'tls-client-required': 'network-tls-client-required',
    'tls-versions': 'network-tls-version-range',
    'tls-mismatch': 'network-tls-mismatch',
    'tls-authority': 'network-tls-authority',
    'tls-client-cert': 'network-tls-client-cert',
    'tls-passphrase': 'network-tls-passphrase',
    'tls-ciphers': 'network-tls-ciphers',
    'http-version': 'request-http-version',
    dns: 'request-unreachable',
    refused: 'request-unreachable',
    unreachable: 'request-unreachable',
    closed: 'request-closed',
    unreadable: 'request-unreadable',
    invalid: 'request-invalid',
    'redirect-scheme': 'request-redirect',
    'redirect-limit': 'request-redirect-limit',
    'redirect-unreached': 'request-redirect-unreached',
    'proxy-scheme': 'network-proxy',
    'proxy-url': 'network-proxy-url',
    'proxy-auth': 'network-proxy-auth',
    'proxy-refused': 'network-proxy-refused',
    'proxy-failed': 'network-proxy-failed',
    'proxy-cut': 'network-proxy-failed',
    'too-large': 'request-too-large',
    scheme: 'request-failed',
    unknown: 'request-failed',
};

/**
 * The codes a send that wrote says instead when it was cut short after it connected: the server may
 * have applied the change before the answer failed to come. The other reasons never got past the
 * door, so they say the same whatever the send wrote.
 */
const CODE_OF_CUT_WRITE: Partial<Record<SyncSendReason, ErrorCode>> = {
    closed: 'request-closed-unsure',
    'proxy-cut': 'request-closed-unsure',
    'timeout-total': 'request-timeout-unsure',
};

/** One code for each reason a GraphQL payload cannot be built: the window says which one it was. */
const CODE_OF_PAYLOAD: Record<GraphqlPayloadError['reason'], ErrorCode> = {
    variables: 'graphql-variables-invalid',
    syntax: 'graphql-query-syntax',
    subscription: 'graphql-subscription-over-http',
};

/**
 * The code a GraphQL payload that cannot be built crosses the bridge with, here and over a socket.
 * The detail, such as the line and column of a syntax error, still travels as the message.
 */
export function graphqlPayloadCode(error: GraphqlPayloadError): ErrorCode {
    return CODE_OF_PAYLOAD[error.reason];
}

function codeOfReason(reason: SyncSendReason, { writes }: { writes: boolean }): ErrorCode {
    return (writes ? CODE_OF_CUT_WRITE[reason] : undefined) ?? CODE_OF_REASON[reason];
}

/**
 * The refusal a failed send comes back with. The transport it was handed says whether the error
 * is its own and why; the reason decides the code, and whether the send writes decides whether a
 * cut one says the server may have applied it. The rest is an error of any run.
 */
export function failureOfSend(
    error: unknown,
    reasonOf: SyncTransport['sendReasonOf'],
    sent: { writes: boolean },
): Err {
    const reason = reasonOf(error);

    if (reason !== undefined) {
        return failure(
            codeOfReason(reason, sent),
            error instanceof Error ? error.message : String(error),
        );
    }

    if (error instanceof GraphqlPayloadError) {
        return failure(graphqlPayloadCode(error), error.message);
    }

    if (error instanceof GrpcSendError) {
        return failure(error.code, error.message);
    }

    if (error instanceof RepoFileError) {
        return failure('request-file', error.message);
    }

    return failureOfRun(error);
}

/** What a failed send had of its answer: the transport knows of HTTP, a gRPC call its own. */
export function cutAnswerOf(
    error: unknown,
    cutResponseOf: SyncTransport['cutResponseOf'],
): CutAnswerRead {
    if (error instanceof GrpcSendError) {
        return error.cut ?? {};
    }

    return { response: cutResponseOf(error) };
}

/** A cut answer as it is read: either part may be missing. */
type CutAnswerRead = { [K in keyof CutAnswer]?: CutAnswer[K] | undefined };

/**
 * The refusal with what arrived of the response before the send failed, marked as not whole. `url`
 * is the one asked, as it left.
 */
export function withCutResponse(
    refused: Err,
    { response, answerType }: CutAnswerRead,

    url: string | undefined,
): SendResult {
    if (response === undefined || url === undefined) {
        return refused;
    }

    return {
        ...refused,
        response: { ...typedResponseOf(response, url, answerType), incomplete: true },
    };
}
