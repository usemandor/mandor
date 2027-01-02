import { describe, expect, it } from 'vitest';

import { errorReasonOf } from '../../src/send/error-reason-of.js';

function withCode(code: string, message = 'system error'): Error {
    const error: NodeJS.ErrnoException = new Error(message);

    error.code = code;

    return error;
}

function wrapped(code: string): Error {
    const cause: NodeJS.ErrnoException = new Error('underlying');

    cause.code = code;
    const error = new Error('undici wrapper');

    (error as NodeJS.ErrnoException & { cause?: Error }).cause = cause;

    return error;
}

describe('errorReasonOf', () => {
    it('names the caller abort before anything else', () => {
        expect(errorReasonOf(withCode('ECONNREFUSED'), 'user')).toBe('aborted');
        expect(errorReasonOf(undefined, 'user')).toBe('aborted');
    });

    it('names the total timeout when the total clock fired', () => {
        expect(errorReasonOf(undefined, 'total')).toBe('timeout-total');
    });

    it.each([
        ['UND_ERR_CONNECT_TIMEOUT', 'timeout-connect'],
        ['ENOTFOUND', 'dns'],
        ['EAI_AGAIN', 'dns'],
        ['ECONNREFUSED', 'refused'],
        ['UND_ERR_ABORTED', 'aborted'],
        ['UND_ERR_HEADERS_TIMEOUT', 'timeout-total'],
        ['UND_ERR_BODY_TIMEOUT', 'timeout-total'],
        ['EHOSTUNREACH', 'unreachable'],
        ['ENETUNREACH', 'unreachable'],
        ['ENETDOWN', 'unreachable'],
        ['ETIMEDOUT', 'unreachable'],
        ['EADDRNOTAVAIL', 'unreachable'],
        ['ECONNRESET', 'closed'],
        ['ECONNABORTED', 'closed'],
        ['EPIPE', 'closed'],
        ['ECANCELED', 'closed'],
        ['UND_ERR_SOCKET', 'closed'],
        ['UND_ERR_CLOSED', 'closed'],
        ['UND_ERR_INVALID_ARG', 'invalid'],
        ['UND_ERR_NOT_SUPPORTED', 'invalid'],
    ])('maps the code %s to %s', (code, reason) => {
        expect(errorReasonOf(withCode(code), 'none')).toBe(reason);
    });

    /** Node gives the aggregate of a name with several addresses no code when it has no attempt. */
    it('reads the code from the first attempt when the aggregate carries none', () => {
        const error = new AggregateError([withCode('EHOSTUNREACH'), withCode('ECONNREFUSED')]);

        expect(errorReasonOf(error, 'none')).toBe('unreachable');
    });

    it('reads the code from the cause when undici wrapped it', () => {
        expect(errorReasonOf(wrapped('ECONNREFUSED'), 'none')).toBe('refused');
    });

    it.each([
        ['CERT_HAS_EXPIRED', 'certificate has expired'],
        ['ERR_TLS_CERT_ALTNAME_INVALID', 'host name mismatch'],
        [undefined, 'unable to verify the first certificate'],
    ])('maps the certificate failure %s to tls', (code, message) => {
        const error = code === undefined ? new Error(message) : withCode(code, message);

        expect(errorReasonOf(error, 'none')).toBe('tls');
    });

    it.each([
        ['ERR_SSL_WRONG_VERSION_NUMBER', 'tls-plain'],
        ['ERR_SSL_PACKET_LENGTH_TOO_LONG', 'tls-plain'],
        ['ERR_SSL_TLSV13_ALERT_CERTIFICATE_REQUIRED', 'tls-client-required'],
        ['ERR_SSL_NO_PROTOCOLS_AVAILABLE', 'tls-versions'],
        ['ERR_SSL_DATA_LENGTH_TOO_LONG', 'tls-plain'],
        ['ERR_SSL_ENCRYPTED_LENGTH_TOO_LONG', 'tls-plain'],
        ['ERR_SSL_TLSV1_ALERT_CERTIFICATE_REQUIRED', 'tls-client-required'],
        ['ERR_SSL_NO_SUPPORTED_VERSIONS_ENABLED', 'tls-versions'],
        ['ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION', 'tls-mismatch'],
        ['ERR_SSL_SSL/TLS_ALERT_HANDSHAKE_FAILURE', 'tls-mismatch'],
        ['ERR_SSL_UNSUPPORTED_PROTOCOL', 'tls-mismatch'],
        ['ERR_SSL_TLSV1_ALERT_UNKNOWN_CA', 'tls-client-cert'],
        ['ERR_SSL_SSL/TLS_ALERT_BAD_CERTIFICATE', 'tls-client-cert'],
        ['ERR_SSL_SSLV3_ALERT_CERTIFICATE_UNKNOWN', 'tls-client-cert'],
        ['UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'tls-authority'],
        ['SELF_SIGNED_CERT_IN_CHAIN', 'tls-authority'],
        ['DEPTH_ZERO_SELF_SIGNED_CERT', 'tls-authority'],
        ['UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'tls-authority'],
    ])('names %s as %s', (code, reason) => {
        expect(errorReasonOf(withCode(code), 'none')).toBe(reason);
    });

    /** The code is the library's text, not ours: a name an object answers to must find nothing. */
    it('names no reason for a code that only an object member answers to', () => {
        expect(errorReasonOf(withCode('constructor'), 'none')).toBe('unknown');
    });

    it('reads no code that is not a text', () => {
        const error = Object.assign(new Error('odd'), { code: 42 });

        expect(errorReasonOf(error, 'none')).toBe('unknown');
    });

    it('maps anything else to unknown', () => {
        expect(errorReasonOf(new Error('something odd'), 'none')).toBe('unknown');
        expect(errorReasonOf('not even an error', 'none')).toBe('unknown');
    });
});
