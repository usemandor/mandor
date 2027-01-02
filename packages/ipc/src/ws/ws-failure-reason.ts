import type { ConnectionTransport } from '@mandor/schema';
import { z } from 'zod';

import type { ErrorCode } from '../result/error-code.js';

/** Why a socket could not open, as main tells the window. The transport names the same ones. */
export const wsFailureReasonSchema = z.enum([
    'dns',
    'refused',
    'tls',
    'tls-client-cert',
    'tls-passphrase',
    'tls-plain',
    'tls-client-required',
    'tls-versions',
    'tls-mismatch',
    'tls-authority',
    'tls-cut',
    'proxy-url',
    'proxy-auth',
    'proxy-refused',
    'proxy-failed',
    'timeout',
    'rejected',
    'closed',
    'keepalive',
    'too-large',
    'protocol',
    'foreign',
    'unanswered',
    'mqtt-version',
    'not-websocket',
    'subprotocol',
    'no-content',
    'not-stream',
    'unreadable',
    'redirected',
    'unauthorized',
    'auth',
    'sign-in',
    'script',
    'unknown',
]);

export type WsFailureReason = z.infer<typeof wsFailureReasonSchema>;

/**
 * What the window says for each reason. A name that does not resolve and a port nobody listens
 * on ask the same of the user: check the address and the network.
 */
export const WS_FAILURE_CODE: Record<WsFailureReason, ErrorCode> = {
    dns: 'ws-open-unreachable',
    refused: 'ws-open-unreachable',
    tls: 'ws-open-tls',
    'tls-client-cert': 'network-tls-client-cert',
    'tls-passphrase': 'network-tls-passphrase',
    'tls-plain': 'network-tls-plain',
    'tls-client-required': 'network-tls-client-required',
    'tls-versions': 'network-tls-version-range',
    'tls-mismatch': 'network-tls-mismatch',
    'tls-authority': 'network-tls-authority',
    'tls-cut': 'network-tls-cut',
    'proxy-url': 'network-proxy-url',
    'proxy-auth': 'network-proxy-auth',
    'proxy-refused': 'network-proxy-refused',
    'proxy-failed': 'network-proxy-failed',
    timeout: 'ws-open-timeout',
    rejected: 'ws-open-rejected',
    closed: 'ws-open-closed',
    keepalive: 'ws-keepalive-expired',
    'too-large': 'ws-message-too-large',
    protocol: 'ws-protocol-error',
    // Who was expected is what the words are about: `wsFailureCode` knows it.
    foreign: 'ws-open-failed',
    unanswered: 'ws-open-failed',
    'mqtt-version': 'mqtt-open-version',
    'not-websocket': 'ws-open-not-websocket',
    subprotocol: 'ws-open-subprotocol',
    'no-content': 'ws-open-no-content',
    'not-stream': 'ws-open-not-stream',
    unreadable: 'request-unreadable',
    redirected: 'ws-open-redirected',
    unauthorized: 'ws-open-unauthorized',
    auth: 'auth-token-failed',
    'sign-in': 'auth-interactive',
    script: 'script-failed',
    unknown: 'ws-open-failed',
};

/** The reasons whose words say who was expected to answer. */
type WordedByTransport = 'foreign' | 'unanswered';

/** Typed by transport, so a new connection type does not compile until it has its words. */
const WORDS_OF_TRANSPORT: Record<ConnectionTransport, Record<WordedByTransport, ErrorCode>> = {
    graphql: { foreign: 'ws-open-not-websocket', unanswered: 'ws-open-failed' },
    grpc: { foreign: 'request-not-grpc', unanswered: 'grpc-unanswered' },
    mqtt: { foreign: 'mqtt-open-foreign', unanswered: 'mqtt-open-unanswered' },
    socketio: { foreign: 'ws-open-not-socketio', unanswered: 'ws-open-failed' },
    sse: { foreign: 'ws-open-not-stream', unanswered: 'ws-open-failed' },
    stomp: { foreign: 'stomp-open-foreign', unanswered: 'stomp-open-unanswered' },
    websocket: { foreign: 'ws-open-not-websocket', unanswered: 'ws-open-failed' },
};

/** What the window says of a reason, on a connection of this type when it is known. */
export function wsFailureCode(
    reason: WsFailureReason,
    transport: ConnectionTransport | undefined,
): ErrorCode {
    const own: Partial<Record<WsFailureReason, ErrorCode>> =
        transport === undefined ? {} : WORDS_OF_TRANSPORT[transport];

    return own[reason] ?? WS_FAILURE_CODE[reason];
}
