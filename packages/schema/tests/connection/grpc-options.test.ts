import { describe, expect, it } from 'vitest';

import { grpcOptionsSchema } from '../../src/connection/grpc-options.js';
import { parseConnection, type GrpcOptions } from '../../src/index.js';

const SERVER = {
    environmentId: null,
    headers: [],
    id: 'echo',
    name: 'Echo',
    transport: 'grpc',
    url: 'grpcs://api.test:443',
};

const OPTIONS = {
    definition: 'echo',
    authority: 'api.internal',
    deadlineMs: 5_000,
    includeDefaults: false,
    keepaliveMs: 30_000,
    maximumMessageSizeKiB: 64,
    verifyCertificate: false,
} satisfies GrpcOptions;

describe('grpcOptionsSchema', () => {
    it('keeps every setting of a gRPC connection', () => {
        expect(parseConnection({ ...SERVER, grpc: OPTIONS }).grpc).toEqual(OPTIONS);
    });

    it.each([
        { deadlineMs: 0 },
        { keepaliveMs: -1 },
        { maximumMessageSizeKiB: 262_145 },
        { definition: '../echo' },
    ])('refuses %j', (options) => {
        expect(grpcOptionsSchema.safeParse(options).success).toBe(false);
    });

    it.each(['grpc://api.test:50051', 'grpcs://api.test', '{{grpcUrl}}'])('dials %s', (url) => {
        expect(parseConnection({ ...SERVER, url }).url).toBe(url);
    });

    it('refuses an address no gRPC server is dialed at', () => {
        expect(() => parseConnection({ ...SERVER, url: 'ws://api.test' })).toThrow();
    });
});
