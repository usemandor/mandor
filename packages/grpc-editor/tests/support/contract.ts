import type { GrpcContractSummary, GrpcMethodView } from '@mandor/ipc';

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
const TALK = method('Talk', 'bidi', '{}');

export const CONTRACT: GrpcContractSummary = {
    definitions: JSON.stringify({
        'shop.Order': { properties: { id: { type: 'string' } }, type: 'object' },
    }),
    missing: [],
    services: [{ comment: '', methods: [GET_ORDER, WATCH_ORDERS, TALK], name: 'shop.Orders' }],
};
