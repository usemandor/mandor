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
    'proxy-url',
    'proxy-auth',
    'proxy-refused',
    'proxy-failed',
    'timeout',
    'rejected',
    'keepalive',
    'too-large',
    'protocol',
    'foreign',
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
    'proxy-url': 'network-proxy-url',
    'proxy-auth': 'network-proxy-auth',
    'proxy-refused': 'network-proxy-refused',
    'proxy-failed': 'network-proxy-failed',
    timeout: 'ws-open-timeout',
    rejected: 'ws-open-rejected',
    keepalive: 'ws-keepalive-expired',
    'too-large': 'ws-message-too-large',
    protocol: 'ws-protocol-error',
    foreign: 'ws-open-not-socketio',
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
