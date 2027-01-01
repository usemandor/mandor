import { itemResource } from '@mandor/collections';
import type { GrpcContractSummary, GrpcMethodView } from '@mandor/ipc';
import { GRPC_REQUEST_ITEM_KIND, grpcRequestItemSchema, type SendableOf } from '@mandor/schema';

export const GRPC_RESOURCE = itemResource('Local', 'local', 'orders');

function method(name: string, kind: GrpcMethodView['kind'], example: string): GrpcMethodView {
    return {
        comment: '',
        example,
        input: 'shop.Order',
        kind,
        name,
        path: `shop.Orders/${name}`,
    };
}

export const GET_ORDER = method('Get', 'unary', '{\n    "id": ""\n}');
export const WATCH_ORDERS = method('Watch', 'server', '{}');
export const TALK = method('Talk', 'bidi', '{}');

export const CONTRACT: GrpcContractSummary = {
    definitions: JSON.stringify({
        'shop.Order': { properties: { id: { type: 'string' } }, type: 'object' },
    }),
    missing: [],
    services: [{ comment: '', methods: [GET_ORDER, WATCH_ORDERS, TALK], name: 'shop.Orders' }],
};

/** A gRPC request that reads the definition `orders`, unless the block says otherwise. */
export function grpcRequest(block: Record<string, unknown> = {}): SendableOf<'grpc'> {
    return {
        ...grpcRequestItemSchema.parse({
            grpc: { definition: 'orders', message: '', method: '', ...block },
            name: 'orders',
            url: 'localhost:50051',
        }),
        kind: GRPC_REQUEST_ITEM_KIND,
    };
}
