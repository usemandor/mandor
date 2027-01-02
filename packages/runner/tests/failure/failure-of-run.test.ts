import { describe, expect, it } from 'vitest';

import { ClientCertificateError } from '@mandor/grpc';
import { FormatError, FormatVersionError, IdError } from '@mandor/schema';
import { FileReadError } from '@mandor/store-fs';
import { UnsafeAuthorityError } from '@mandor/vars';

import { AuthTokenError } from '../../src/auth/auth-token-error.js';
import { failureOfRun } from '../../src/failure/failure-of-run.js';
import { GrpcSendError } from '../../src/grpc/grpc-send-error.js';
import { NetworkFileError } from '../../src/network/network-file-error.js';
import { UnsupportedProxyError } from '../../src/network/unsupported-proxy-error.js';

describe('the refusal an error of a run becomes', () => {
    /** Each way a token can fail has a text of its own, so the code travels as it is. */
    it('keeps the code of a token that did not come', () => {
        for (const code of ['auth-token-failed', 'auth-cancelled', 'auth-interactive'] as const) {
            expect(failureOfRun(new AuthTokenError(code, 'detail')).error.code).toBe(code);
        }
    });

    it.each<[string, Error, string]>([
        [
            'a certificate gone from disk',
            new NetworkFileError('ca.pem', new Error('x')),
            'network-file',
        ],
        ['a proxy no transport speaks', new UnsupportedProxyError('QUIC'), 'network-proxy'],
        [
            'a file of the work that cannot be read',
            new FileReadError({ path: 'a', message: 'b' }),
            'fs-read',
        ],
        ['a file of a newer build', new FormatVersionError(9, 2, 'repo'), 'format-newer'],
        ['an id the domain refuses', new IdError('..'), 'bad-request'],
        ['a shape the domain refuses', new FormatError(['broken']), 'bad-request'],
        ['a variable in the host of a url', new UnsafeAuthorityError('token'), 'bad-request'],
        [
            'a client certificate nothing can be dialled with',
            new ClientCertificateError('client-certificate', 'bad pem'),
            'network-tls-client-cert',
        ],
        [
            'a passphrase that does not open the client key',
            new ClientCertificateError('tls-passphrase', 'bad decrypt'),
            'network-tls-passphrase',
        ],
    ])('names %s', (_what, error, code) => {
        expect(failureOfRun(error)).toEqual({ ok: false, error: { code, message: error.message } });
    });

    it('keeps the code of a gRPC call that was refused', () => {
        const refused = new GrpcSendError('grpc-streaming-method', 'streams from the client');

        expect(failureOfRun(refused).error.code).toBe('grpc-streaming-method');
    });

    it('calls anything it does not recognise unknown', () => {
        expect(failureOfRun('odd')).toEqual({
            ok: false,
            error: { code: 'unknown', message: 'odd' },
        });
    });
});
