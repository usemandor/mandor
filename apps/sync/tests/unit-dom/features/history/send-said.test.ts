import { describe, expect, it } from 'vitest';

import {
    sendAddressOf,
    sendMarkOf,
    sendNameOf,
    sentKindOf,
} from '../../../../src/renderer/features/history/lib/send-said.js';

const GRPC = { method: 'POST', grpc: { method: 'shop.Orders/Get' } };

describe('how a remembered send is told', () => {
    it('reads its protocol from the block its entry carries', () => {
        expect(sentKindOf({ graphql: {} })).toBe('graphql');
        expect(sentKindOf(GRPC)).toBe('grpc');
        expect(sentKindOf({})).toBe('http');
    });

    it('marks it with its protocol, and with its verb when it is plain HTTP', () => {
        expect(sendMarkOf({ method: 'POST', graphql: {} })).toBe('GQL');
        expect(sendMarkOf(GRPC)).toBe('GRPC');
        expect(sendMarkOf({ method: 'PUT' })).toBe('PUT');
    });

    it('names a gRPC call by its method and adds it to the address of the server', () => {
        expect(sendNameOf('/', GRPC)).toBe('shop.Orders/Get');
        expect(sendNameOf('/orders', {})).toBe('/orders');
        expect(sendAddressOf('http://localhost:50051/', GRPC)).toBe(
            'http://localhost:50051/shop.Orders/Get',
        );
        expect(sendAddressOf('http://localhost/orders', {})).toBe('http://localhost/orders');
    });
});
