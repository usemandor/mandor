import { describe, expect, it } from 'vitest';

import { dialledGrpcConnection } from '../../src/grpc/grpc-connection-of.js';

describe('what a gRPC connection is dialled with', () => {
    it('sends the headers as metadata and takes its own settings', () => {
        const dialled = dialledGrpcConnection('grpcs://api.test:443', {
            headers: { 'x-team': 'one' },
            verifyCertificate: false,
            handshakeTimeoutMs: 3_000,
            maximumPayloadBytes: 2048,
            settings: { authority: 'other.test', keepaliveMs: 30_000 },
        });

        expect(dialled).toMatchObject({
            url: 'grpcs://api.test:443',
            metadata: [{ key: 'x-team', value: 'one' }],
            tls: { verify: false },
            authority: 'other.test',
            keepaliveMs: 30_000,
            connectTimeoutMs: 3_000,
            maxReceiveBytes: 2048,
        });
    });

    it('checks the certificate and waits as any socket unless told otherwise', () => {
        const dialled = dialledGrpcConnection('grpc://api.test:80', {});

        expect(dialled.tls).toEqual({});
        expect(dialled.metadata).toEqual([]);
        expect(dialled.connectTimeoutMs).toBe(20_000);
    });
});
