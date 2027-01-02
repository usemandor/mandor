import { describe, expect, it } from 'vitest';

import { WS_FAILURE_CODE, wsFailureCode } from '../../src/index.js';
import { wsFailureReasonSchema } from '../../src/ws/ws-failure-reason.js';

describe('why a socket could not open', () => {
    it('asks the same of the user for a name that does not resolve and a port nobody answers', () => {
        expect(WS_FAILURE_CODE.dns).toBe('ws-open-unreachable');
        expect(WS_FAILURE_CODE.refused).toBe('ws-open-unreachable');
    });

    it('keeps the general words for a failure nobody could name', () => {
        expect(WS_FAILURE_CODE.unknown).toBe('ws-open-failed');
    });

    it('gives every other reason words of its own', () => {
        const named = ['tls', 'timeout', 'rejected', 'keepalive', 'too-large'] as const;

        expect(new Set(named.map((reason) => WS_FAILURE_CODE[reason])).size).toBe(named.length);
    });

    it('says a cut by Mandor in words that name the cause, not the open', () => {
        expect(WS_FAILURE_CODE.keepalive).toBe('ws-keepalive-expired');
        expect(WS_FAILURE_CODE['too-large']).toBe('ws-message-too-large');
    });

    it('has words for who breaks the protocol, whichever it is', () => {
        expect(WS_FAILURE_CODE.protocol).toBe('ws-protocol-error');
    });

    it.each([
        ['websocket', 'ws-open-not-websocket'],
        ['graphql', 'ws-open-not-websocket'],
        ['socketio', 'ws-open-not-socketio'],
        ['sse', 'ws-open-not-stream'],
        ['mqtt', 'mqtt-open-foreign'],
        ['stomp', 'stomp-open-foreign'],
        ['grpc', 'request-not-grpc'],
    ] as const)(
        'names what a %s connection expected when another thing answers',
        (transport, code) => {
            expect(wsFailureCode('foreign', transport)).toBe(code);
        },
    );

    it('says what to check of a broker that hangs up on the CONNECT', () => {
        expect(wsFailureCode('unanswered', 'mqtt')).toBe('mqtt-open-unanswered');
        expect(wsFailureCode('unanswered', 'stomp')).toBe('stomp-open-unanswered');
        expect(wsFailureCode('unanswered', 'grpc')).toBe('grpc-unanswered');
        expect(wsFailureCode('unanswered', 'websocket')).toBe('ws-open-failed');
        expect(wsFailureReasonSchema.safeParse('unanswered').success).toBe(true);
    });

    it('says to choose the other version when the broker does not speak this one', () => {
        expect(wsFailureCode('mqtt-version', 'mqtt')).toBe('mqtt-open-version');
    });

    it('keeps the general words when nobody knows what was expected', () => {
        expect(wsFailureCode('foreign', undefined)).toBe('ws-open-failed');
        expect(wsFailureCode('refused', undefined)).toBe('ws-open-unreachable');
        expect(wsFailureCode('refused', 'mqtt')).toBe('ws-open-unreachable');
    });

    it('names a websocket handshake that failed without a refusal', () => {
        expect(WS_FAILURE_CODE['not-websocket']).toBe('ws-open-not-websocket');
        expect(WS_FAILURE_CODE.subprotocol).toBe('ws-open-subprotocol');
    });

    it('asks something of its own for each answer that turns an event stream down', () => {
        expect(WS_FAILURE_CODE['no-content']).toBe('ws-open-no-content');
        expect(WS_FAILURE_CODE['not-stream']).toBe('ws-open-not-stream');
        expect(WS_FAILURE_CODE.redirected).toBe('ws-open-redirected');
        expect(WS_FAILURE_CODE.unauthorized).toBe('ws-open-unauthorized');
        expect(WS_FAILURE_CODE.unreadable).toBe('request-unreadable');
    });

    it('names an unusable client certificate and its passphrase as a send does', () => {
        expect(WS_FAILURE_CODE['tls-client-cert']).toBe('network-tls-client-cert');
        expect(WS_FAILURE_CODE['tls-passphrase']).toBe('network-tls-passphrase');
    });

    it('names what stopped at the proxy as a send does', () => {
        expect(WS_FAILURE_CODE['proxy-auth']).toBe('network-proxy-auth');
        expect(WS_FAILURE_CODE['proxy-refused']).toBe('network-proxy-refused');
        expect(WS_FAILURE_CODE['proxy-failed']).toBe('network-proxy-failed');
        expect(WS_FAILURE_CODE['proxy-url']).toBe('network-proxy-url');
    });

    it('names why the TLS handshake failed as a send does', () => {
        expect(WS_FAILURE_CODE['tls-plain']).toBe('network-tls-plain');
        expect(WS_FAILURE_CODE['tls-client-required']).toBe('network-tls-client-required');
        expect(WS_FAILURE_CODE['tls-versions']).toBe('network-tls-version-range');
        expect(WS_FAILURE_CODE['tls-mismatch']).toBe('network-tls-mismatch');
        expect(WS_FAILURE_CODE['tls-authority']).toBe('network-tls-authority');
    });

    it('refuses a reason the transport never names', () => {
        expect(wsFailureReasonSchema.safeParse('sleepy').success).toBe(false);
    });
});
