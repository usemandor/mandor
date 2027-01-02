import { describe, expect, it } from 'vitest';

import { errorMessageOf } from '../../src/send/error-message-of.js';

function withCode(code: string, message = ''): Error {
    return Object.assign(new Error(message), { code });
}

describe('the words of a failed send', () => {
    it('keeps what the error said', () => {
        expect(errorMessageOf(new Error('invalid User-Agent header'))).toBe(
            'invalid User-Agent header',
        );
    });

    /** Node fails a name with two families so: an empty aggregate that holds each attempt. */
    it('says every attempt of an error that stands for several, each on its line', () => {
        const error = new AggregateError([
            withCode('ECONNREFUSED', 'connect ECONNREFUSED ::1:81'),
            withCode('ECONNREFUSED', 'connect ECONNREFUSED 127.0.0.1:81'),
        ]);

        expect(errorMessageOf(error)).toBe(
            'connect ECONNREFUSED ::1:81\nconnect ECONNREFUSED 127.0.0.1:81',
        );
    });

    it('says an attempt repeated word for word once', () => {
        const same = 'connect ETIMEDOUT 10.0.0.1:443';
        const error = new AggregateError([new Error(same), new Error(same)]);

        expect(errorMessageOf(error)).toBe(same);
    });

    it('says what a silent error wraps', () => {
        const error = new Error('', { cause: new Error('other side closed') });

        expect(errorMessageOf(error)).toBe('other side closed');
    });

    it('says the code of an error with no words at all', () => {
        expect(errorMessageOf(withCode('ECONNRESET'))).toBe('ECONNRESET');
    });

    it('says at least the name of an error that carries nothing', () => {
        expect(errorMessageOf(new TypeError(''))).toBe('TypeError');
    });

    it('says what was thrown when it is not an error', () => {
        expect(errorMessageOf('socket hang up')).toBe('socket hang up');
        expect(errorMessageOf('')).toBe('unknown error');
    });

    it.each([
        [
            'OpenSSL',
            '80D90000:error:0A00010B:SSL routines:tls_validate_record_header:wrong version number:ssl\\record\\methods\\tlsany_meth.c:77:\n',
            'wrong version number',
        ],
        [
            'BoringSSL',
            '56143813140352:error:100000f7:SSL routines:OPENSSL_internal:WRONG_VERSION_NUMBER:../../third_party/boringssl/src/ssl/tls_record.cc:127:\n',
            'wrong version number',
        ],
        [
            'an alert',
            'write EPROTO 80D90000:error:0A000410:SSL routines:ssl3_read_bytes:ssl/tls alert handshake failure:ssl\\record\\rec_layer_s3.c:918:SSL alert number 40\n',
            'write EPROTO ssl/tls alert handshake failure',
        ],
    ])('tells an error of %s by its reason alone', (_library, raw, said) => {
        expect(errorMessageOf(new Error(raw))).toBe(said);
    });
});
