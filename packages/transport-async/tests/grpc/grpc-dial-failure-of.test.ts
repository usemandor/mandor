import { ChannelOpenError, ClientCertificateError, type ConnectFailure } from '@mandor/grpc';
import { describe, expect, it } from 'vitest';

import { ClientCertError } from '../../src/client/client-cert-error.js';
import { grpcDialFailureOf } from '../../src/grpc/grpc-dial-failure-of.js';
import { GrpcOpenError } from '../../src/grpc/grpc-open-error.js';

function neverOpened(failure: ConnectFailure | undefined): ChannelOpenError {
    return new ChannelOpenError({
        kind: 'end',
        code: 14,
        name: 'UNAVAILABLE',
        message: 'what OpenSSL said',
        trailers: [],
        details: [],
        source: 'client',
        failure,
    });
}

describe('why a gRPC connection did not open (grpcDialFailureOf)', () => {
    it.each([
        ['unresolved', 'dns'],
        ['unreachable', 'refused'],
        ['client-certificate', 'tls-client-cert'],
        ['no-http2', 'foreign'],
        [undefined, 'unknown'],
    ] as const)('tells a channel that failed with %s as %s, in its words', (failure, reason) => {
        const told = grpcDialFailureOf(neverOpened(failure));

        expect(told).toBeInstanceOf(GrpcOpenError);
        expect(told).toMatchObject({ reason, message: 'what OpenSSL said' });
    });

    it.each([
        ['client-certificate', 'tls-client-cert'],
        ['tls-passphrase', 'tls-passphrase'],
    ] as const)('tells a %s refused before dialling as %s', (refused, reason) => {
        const told = grpcDialFailureOf(new ClientCertificateError(refused, 'bad decrypt'));

        expect(told).toBeInstanceOf(ClientCertError);
        expect(told).toMatchObject({ reason });
        expect(told.message).toContain('bad decrypt');
    });

    it('leaves any other error as it was raised', () => {
        const raised = new TypeError('no url');

        expect(grpcDialFailureOf(raised)).toBe(raised);
    });

    it('makes an error of what is not one, saying it as it reads', () => {
        expect(grpcDialFailureOf('gave up')).toEqual(new Error('gave up'));
    });
});
