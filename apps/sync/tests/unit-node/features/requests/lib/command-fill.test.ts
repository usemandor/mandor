import { createSendableItem, type GrpcurlRequest } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { applyGrpcurl } from '../../../../../src/renderer/features/requests/lib/apply-grpcurl.js';
import { commandFillOf } from '../../../../../src/renderer/features/requests/lib/command-fill.js';
import { grpcBlockOf } from '../../../../../src/renderer/features/requests/lib/grpc-block-of.js';

const SAID: GrpcurlRequest = {
    url: 'localhost:50051',
    headers: [{ key: 'x-team', value: 'a', enabled: true }],
    settings: {},
    grpc: { method: 'shop.Orders/Get', message: '{}' },
};

describe('what a pasted command does to a request', () => {
    it('makes a gRPC request of a grpcurl and keeps what the command does not say', () => {
        const current = createSendableItem({ kind: 'grpc', name: 'Orders' });
        const held = { ...current, grpc: { method: '', message: '', definition: 'shop' } };
        const fill = commandFillOf({ kind: 'grpc', request: SAID, notices: [] });
        const filled = fill.apply(held);

        expect(fill.kind).toBe('grpc');
        expect(filled).toEqual(applyGrpcurl(held, SAID));
        expect(filled).toMatchObject({ name: 'Orders', url: SAID.url, headers: SAID.headers });
        expect(grpcBlockOf(filled)).toEqual({
            method: 'shop.Orders/Get',
            message: '{}',
            definition: 'shop',
        });
    });

    it('finds no call in a request that is not gRPC', () => {
        expect(
            grpcBlockOf(createSendableItem({ kind: 'request', name: 'Orders' })),
        ).toBeUndefined();
    });
});
