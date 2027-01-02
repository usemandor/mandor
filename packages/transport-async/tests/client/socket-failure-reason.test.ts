import { describe, expect, it } from 'vitest';

import { KeepaliveExpiredError } from '../../src/client/keepalive-expired-error.js';
import { isRefusal, socketFailureReasonOf } from '../../src/client/socket-failure-reason.js';
import { StompProtocolError } from '../../src/stomp/stomp-protocol-error.js';
import { StompRefusedError } from '../../src/stomp/stomp-refused-error.js';

/** A Node error as the network layer raises it: a message and the system code beside it. */
function systemError(message: string, code: string): Error {
    return Object.assign(new Error(message), { code });
}

/**
 * What Socket.IO raises when its websocket underneath fails: the error event of `ws`, with the
 * error of the network layer inside it. Shapes as socket.io-client 4 and engine.io-client 6 give
 * them under Node.
 */
function overWebsocket(cause: Error): Error {
    return Object.assign(new Error('websocket error'), {
        type: 'TransportError',
        description: { type: 'error', message: cause.message, error: cause },
    });
}

/** A polling request that failed: the status it got, and the request that keeps the cause. */
function overPolling(status: number, cause?: Error): Error {
    return Object.assign(new Error('xhr poll error'), {
        type: 'TransportError',
        description: status,
        context: { status, statusText: cause },
    });
}

describe('why a socket could not open', () => {
    it.each([
        ['dns', systemError('getaddrinfo ENOTFOUND nowhere.invalid', 'ENOTFOUND')],
        ['dns', systemError('getaddrinfo EAI_AGAIN nowhere.invalid', 'EAI_AGAIN')],
        ['refused', systemError('connect ECONNREFUSED 127.0.0.1:1', 'ECONNREFUSED')],
        ['timeout', systemError('connect ETIMEDOUT 10.0.0.1:443', 'ETIMEDOUT')],
        ['closed', systemError('socket hang up', 'ECONNRESET')],
        ['closed', systemError('read ECONNRESET', 'ECONNRESET')],
        ['closed', systemError('write EPIPE', 'EPIPE')],
        ['closed', systemError('write ECONNABORTED', 'ECONNABORTED')],
        ['closed', systemError('other side closed', 'UND_ERR_SOCKET')],
        [
            'tls-cut',
            systemError(
                'Client network socket disconnected before secure TLS connection was established',
                'ECONNRESET',
            ),
        ],
        ['foreign', systemError('Parse Error: Expected HTTP/', 'HPE_INVALID_CONSTANT')],
        ['tls-authority', systemError('self-signed certificate', 'DEPTH_ZERO_SELF_SIGNED_CERT')],
        ['tls-authority', systemError('unable to verify', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE')],
        ['tls', systemError('altname', 'ERR_TLS_CERT_ALTNAME_INVALID')],
        ['tls-plain', systemError('wrong version number', 'ERR_SSL_WRONG_VERSION_NUMBER')],
        ['tls-plain', systemError('write EPROTO: wrong version number', 'EPROTO')],
        ['tls-client-required', systemError('alert', 'ERR_SSL_TLSV13_ALERT_CERTIFICATE_REQUIRED')],
        ['tls-versions', systemError('no protocols', 'ERR_SSL_NO_PROTOCOLS_AVAILABLE')],
        ['tls-mismatch', systemError('alert', 'ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION')],
        ['tls-mismatch', systemError('alert', 'ERR_SSL_SSL/TLS_ALERT_HANDSHAKE_FAILURE')],
        // The same failures as Electron tells them, which carries BoringSSL.
        [
            'tls-plain',
            systemError(
                'write EPROTO: OPENSSL_internal:WRONG_VERSION_NUMBER:tls_record.cc',
                'EPROTO',
            ),
        ],
        ['tls-plain', systemError('length', 'ERR_SSL_ENCRYPTED_LENGTH_TOO_LONG')],
        ['tls-client-required', systemError('alert', 'ERR_SSL_TLSV1_ALERT_CERTIFICATE_REQUIRED')],
        ['tls-versions', systemError('versions', 'ERR_SSL_NO_SUPPORTED_VERSIONS_ENABLED')],
        ['tls', systemError('write EPROTO', 'EPROTO')],
        ['tls-mismatch', systemError('write EPROTO: tlsv1 alert protocol version', 'EPROTO')],
        ['tls-mismatch', systemError('write EPROTO: SSLV3_ALERT_HANDSHAKE_FAILURE', 'EPROTO')],
        ['tls-client-required', systemError('tlsv13 alert certificate required', 'EPROTO')],
        [
            'tls-client-cert',
            systemError('tlsv1 alert unknown ca', 'ERR_SSL_TLSV1_ALERT_UNKNOWN_CA'),
        ],
        ['refused', systemError('connect ENETUNREACH 10.0.0.1:443', 'ENETUNREACH')],
        ['refused', systemError('connect EHOSTUNREACH 10.0.0.1:443', 'EHOSTUNREACH')],
    ])('reads %s from the code of a websocket error', (reason, error) => {
        expect(socketFailureReasonOf(error)).toBe(reason);
    });

    it.each([
        ['timeout', 'Opening handshake has timed out'],
        ['rejected', 'Unexpected server response: 401'],
    ])('reads %s from what ws says when no code does', (reason, message) => {
        expect(socketFailureReasonOf(new Error(message))).toBe(reason);
    });

    /** The SOCKS client words its failures and puts no code on them. */
    it.each([
        ['refused', 'connect ECONNREFUSED 127.0.0.1:1080'],
        ['dns', 'getaddrinfo ENOTFOUND proxy.invalid'],
        ['timeout', 'Proxy connection timed out'],
        ['refused', 'Socks5 proxy rejected connection - ConnectionRefused'],
        ['refused', 'Socks4 Proxy rejected connection - (Rejected)'],
        ['rejected', 'Socks5 Authentication failed'],
    ])('reads %s from what a SOCKS proxy says: %s', (reason, message) => {
        expect(socketFailureReasonOf(new Error(message))).toBe(reason);
    });

    it('reads the cause Socket.IO wraps inside the websocket it dialled', () => {
        const refused = systemError('connect ECONNREFUSED 127.0.0.1:1', 'ECONNREFUSED');
        const rejected = new Error('Unexpected server response: 403');

        expect(socketFailureReasonOf(overWebsocket(refused))).toBe('refused');
        expect(socketFailureReasonOf(overWebsocket(rejected))).toBe('rejected');
    });

    it('reads the cause a failed polling request keeps, or the status it answered', () => {
        const dns = systemError('getaddrinfo ENOTFOUND nowhere.invalid', 'ENOTFOUND');

        expect(socketFailureReasonOf(overPolling(0, dns))).toBe('dns');
        expect(socketFailureReasonOf(overPolling(401))).toBe('rejected');
        expect(socketFailureReasonOf(overPolling(0))).toBe('unknown');
    });

    it('reads the handshake Socket.IO gave up waiting for as a timeout', () => {
        expect(socketFailureReasonOf(new Error('timeout'))).toBe('timeout');
    });

    /** The server ran its own checks on the namespace and said no, with its own words. */
    it('reads a namespace the server refused to join as rejected', () => {
        const refused = Object.assign(new Error('not authorized'), { data: undefined });

        expect(socketFailureReasonOf(refused)).toBe('rejected');
    });

    it('reads the first attempt of an address that dialled several', () => {
        const both = new AggregateError([
            systemError('connect ECONNREFUSED ::1:80', 'ECONNREFUSED'),
            systemError('connect ECONNREFUSED 127.0.0.1:80', 'ECONNREFUSED'),
        ]);

        expect(socketFailureReasonOf(both)).toBe('refused');
    });

    it('reads the cause an error names', () => {
        const wrapped = new Error('dial failed', {
            cause: systemError('getaddrinfo ENOTFOUND x', 'ENOTFOUND'),
        });

        expect(socketFailureReasonOf(wrapped)).toBe('dns');
    });

    /** Mandor cuts a line itself in two cases, and each says which. */
    it('names the cut of a mute line and the message past the limit', () => {
        expect(socketFailureReasonOf(new KeepaliveExpiredError())).toBe('keepalive');
        expect(
            socketFailureReasonOf(
                systemError('Max payload size exceeded', 'WS_ERR_UNSUPPORTED_MESSAGE_LENGTH'),
            ),
        ).toBe('too-large');
    });

    it.each(['WS_ERR_INVALID_UTF8', 'WS_ERR_EXPECTED_MASK', 'WS_ERR_INVALID_OPCODE'])(
        'reads %s as a broken protocol',
        (code) => {
            expect(socketFailureReasonOf(systemError('Invalid WebSocket frame', code))).toBe(
                'protocol',
            );
        },
    );

    /** A server that is not Socket.IO, or one of the version before. */
    it.each([
        systemError('server error', 'parser error'),
        new Error(
            'It seems you are trying to reach a Socket.IO server in v2.x with a v3.x client, but they are not compatible',
        ),
    ])('reads what is no Socket.IO as foreign: %s', (error) => {
        expect(socketFailureReasonOf(error)).toBe('foreign');
    });

    /** The code is the system's, not ours: a name every object answers to is still unknown. */
    it.each([
        new Error('socket hang up'),
        systemError('busy', 'EBUSY'),
        systemError('odd', 'constructor'),
        'a string thrown as is',
        null,
    ])('says unknown for what it cannot name: %s', (error) => {
        expect(socketFailureReasonOf(error)).toBe('unknown');
    });

    it.each([
        [new StompProtocolError('protocol', 'a frame with no end'), 'protocol'],
        [new StompProtocolError('too-large', 'a frame past the limit'), 'too-large'],
        [new StompRefusedError('Access refused', 'Bad login'), 'rejected'],
    ])('reads the reason a STOMP failure carries: %s', (error, reason) => {
        expect(socketFailureReasonOf(error)).toBe(reason);
    });

    it('stops walking a cause that refers back to itself', () => {
        const looped: Error & { cause?: unknown } = new Error('loop');

        looped.cause = looped;

        expect(socketFailureReasonOf(looped)).toBe('unknown');
    });

    /** undici names it so for an answer that is not HTTP: no code every time, and bytes it kept. */
    it('takes an unreadable answer with no code for something else on the port', () => {
        const unreadable = Object.assign(new Error('Expected HTTP/'), {
            name: 'HTTPParserError',
            data: 'SSH-2.0',
        });

        expect(socketFailureReasonOf(unreadable)).toBe('foreign');
    });

    /** The parsers of Node and of undici keep what they could not read as `data` too. */
    it.each([
        ['what a server said', { data: 'no' }, true],
        ['what a server said with a code of its own', { data: 'no', code: 'ERR_DENIED' }, true],
        ['bytes Node could not read', { data: 'SSH', code: 'HPE_INVALID_CONSTANT' }, false],
        ['bytes undici could not read', { data: 'SSH', name: 'HTTPParserError' }, false],
    ])('tells %s by whether it is a refusal', (_what, raised, refusal) => {
        expect(isRefusal(raised)).toBe(refusal);
    });
});
