import { readFileSync } from 'node:fs';
import { createSecureServer, type Http2SecureServer, type ServerHttp2Stream } from 'node:http2';
import type { AddressInfo } from 'node:net';
import type { SecureVersion } from 'node:tls';

import { writeGrpcDefinition } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { grpcRequestItemSchema, type RequestSettingsOverrides } from '@mandor/schema';

import { frameOf, reply } from '../../../grpc/tests/support/raw-server.js';
import { startSendFixture, type SendFixture } from '../request/support/send-fixture.js';
import { PROTO } from './support/grpc-server.js';

/*
 * What a request says of its handshake reaches the wire of a gRPC call, and is refused as a
 * request over HTTP is refused it.
 */
function certificate(name: string): Buffer {
    return readFileSync(new URL(`../../../grpc/tests/support/tls/${name}`, import.meta.url));
}

let fixture: SendFixture;
let definition: string;
const servers: Http2SecureServer[] = [];

beforeEach(async () => {
    fixture = await startSendFixture();

    const files = [{ path: 'echo.proto', text: PROTO }];
    const written = await writeGrpcDefinition(fixture.root, 'payments', { name: 'Echo', files });

    definition = written.id;
});

afterEach(async () => {
    servers.splice(0).forEach((server) => server.close());
    await fixture.stop();
});

/** A gRPC server that shakes hands up to `maxVersion` alone, and answers an empty message. */
async function serverUpTo(maxVersion: SecureVersion): Promise<string> {
    const pair = { key: certificate('key.pem'), cert: certificate('cert.pem') };
    const server = createSecureServer({ ...pair, maxVersion });

    server.on('stream', (stream: ServerHttp2Stream) => {
        reply(stream, { body: frameOf(Buffer.alloc(0)) });
    });
    servers.push(server);
    await new Promise<void>((listening) => server.listen(0, '127.0.0.1', listening));

    return `grpcs://localhost:${String((server.address() as AddressInfo).port)}`;
}

async function endOf(settings: RequestSettingsOverrides): Promise<string> {
    const url = await serverUpTo('TLSv1.2');
    const grpc = { method: 't.Echo/Unary', message: '{}', definition };
    const parsed = grpcRequestItemSchema.parse({ name: 'Call', url, grpc });
    const item = {
        kind: 'grpc' as const,
        ...parsed,
        settings: { validateTls: false, ...settings },
    };
    const result = await fixture.sendSaved(item);

    return result.ok ? 'sent' : result.error.code;
}

describe('the TLS settings of a gRPC request', () => {
    it('are held to on the wire', async () => {
        expect(await endOf({})).toBe('sent');
        expect(await endOf({ tlsMinVersion: 'TLSv1.3' })).toBe('network-tls-mismatch');
        expect(await endOf({ tlsMaxVersion: 'TLSv1.2' })).toBe('sent');
        expect(await endOf({ tlsCiphers: 'ECDHE-RSA-AES128-GCM-SHA256' })).toBe('sent');
        expect(await endOf({ tlsCiphers: 'ECDHE-ECDSA-AES128-GCM-SHA256' })).toBe(
            'network-tls-mismatch',
        );
    });

    it('are refused as those of a request over HTTP when no handshake can start', async () => {
        const inverted = { tlsMinVersion: 'TLSv1.3', tlsMaxVersion: 'TLSv1.2' } as const;

        expect(await endOf({ tlsCiphers: 'no-such-suite' })).toBe('network-tls-ciphers');
        expect(await endOf(inverted)).toBe('network-tls-version-range');
    });
});
