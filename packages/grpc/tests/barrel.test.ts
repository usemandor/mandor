import { describe, expect, it, vi } from 'vitest';

const loaded = vi.hoisted((): string[] => []);

vi.mock('@grpc/grpc-js', () => {
    loaded.push('@grpc/grpc-js');

    return {};
});

vi.mock('protobufjs', () => {
    loaded.push('protobufjs');

    return {};
});

vi.mock('protobufjs/ext/protojson.js', () => {
    loaded.push('protojson');

    return {};
});

vi.mock('protobufjs/ext/descriptor.js', () => {
    loaded.push('descriptor');

    return {};
});

describe('importing the package', () => {
    it('loads neither gRPC nor protobuf until something is asked of it', async () => {
        const barrel = await import('../src/index.js');

        expect(Object.keys(barrel)).toContain('startGrpcCall');
        expect(loaded).toEqual([]);
    });
});
