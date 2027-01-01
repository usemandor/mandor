import { afterEach, describe, expect, it, vi } from 'vitest';

import { editedUrl } from '../../../../src/renderer/features/requests/lib/edited-url.js';
import {
    grpcErrorDetail,
    grpcFailureLines,
} from '../../../../src/renderer/features/requests/lib/grpc-error-detail.js';
import {
    shortNameOf,
    wholeNameOf,
} from '../../../../src/renderer/features/requests/lib/grpc-method-said.js';
import {
    grpcMessageSchemaOf,
    grpcMethodIn,
    grpcServicesMatching,
    grpcServicesShown,
    messageForMethod,
} from '../../../../src/renderer/features/requests/lib/grpc-methods.js';
import { grpcPlaceOf } from '../../../../src/renderer/features/requests/lib/grpc-place.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';
import {
    CONTRACT,
    GET_ORDER,
    GRPC_RESOURCE,
    grpcRequest,
    WATCH_ORDERS,
} from '../../support/grpc-fixtures.js';

afterEach(() => {
    requestsStore.getState().reset();
    vi.restoreAllMocks();
});

describe('the methods of a gRPC contract (grpc-methods)', () => {
    it('finds the method a request names, and none it does not have', () => {
        expect(grpcMethodIn(CONTRACT, 'shop.Orders/Watch')).toBe(WATCH_ORDERS);
        expect(grpcMethodIn(CONTRACT, 'shop.Orders/Gone')).toBeUndefined();
        expect(grpcMethodIn(null, 'shop.Orders/Watch')).toBeUndefined();
    });

    it('narrows by method or service and leaves out a service with nothing left', () => {
        const [found] = grpcServicesMatching(CONTRACT.services, ' WATCH ');

        expect(found?.methods).toEqual([WATCH_ORDERS]);
        expect(grpcServicesMatching(CONTRACT.services, 'orders/')).toHaveLength(1);
        expect(grpcServicesMatching(CONTRACT.services, 'nothing')).toEqual([]);
    });

    it('draws no more than a hundred methods and counts the rest', () => {
        const methods = Array.from({ length: 60 }, (_, at) => ({
            ...GET_ORDER,
            path: `shop.Orders/Get${String(at)}`,
        }));
        const services = ['shop.Orders', 'shop.Stock'].map((name) => ({
            methods,
            name,
            comment: null,
        }));
        const { services: shown, hidden } = grpcServicesShown(services, '');

        expect(shown.map((service) => service.methods.length)).toEqual([60, 40]);
        expect(hidden).toBe(20);
        expect(grpcServicesShown(services, 'get59')).toMatchObject({ hidden: 0 });
    });

    it('brings the example of a method, and never writes over what the person wrote', () => {
        const empty = grpcRequest().grpc;
        const example = { ...empty, message: GET_ORDER.example };
        const own = { ...empty, message: '{"id":"7"}' };

        expect(messageForMethod(empty, undefined, GET_ORDER)).toBe(GET_ORDER.example);
        expect(messageForMethod(example, GET_ORDER, WATCH_ORDERS)).toBe('{}');
        expect(messageForMethod(own, GET_ORDER, WATCH_ORDERS)).toBe('{"id":"7"}');
    });

    it('makes the schema of a message of the definitions, and none for an unknown type', () => {
        const schema = grpcMessageSchemaOf(CONTRACT, 'shop.Order');

        expect(JSON.parse(schema ?? '{}')).toMatchObject({ $ref: '#/$defs/shop.Order' });
        expect(grpcMessageSchemaOf(CONTRACT, 'toString')).toBeUndefined();
    });
});

describe('where a gRPC contract is read from (grpc-place)', () => {
    it('is the definition when there is one, whatever the server', () => {
        expect(grpcPlaceOf(grpcRequest(), 'local', 'dev')).toBe(
            grpcPlaceOf({ ...grpcRequest(), url: 'other:1' }, 'local', null),
        );
    });

    it('is the server, its environment and its authority with no definition', () => {
        const asked = grpcRequest({ definition: undefined });
        const place = grpcPlaceOf(asked, 'local', 'dev');

        expect(grpcPlaceOf(asked, 'local', 'prod')).not.toBe(place);
        expect(grpcPlaceOf({ ...asked, url: 'other:1' }, 'local', 'dev')).not.toBe(place);
        expect(
            grpcPlaceOf(
                grpcRequest({ authority: 'api.shop', definition: undefined }),
                'local',
                'dev',
            ),
        ).not.toBe(place);
    });
});

describe('what is said of a method and of a failure', () => {
    it('says the service and the method in the button, and the path on hover', () => {
        expect(shortNameOf('acme.shop.Orders/Get', 'Choose')).toBe('Orders/Get');
        expect(shortNameOf('', 'Choose')).toBe('Choose');
        expect(wholeNameOf('acme.shop.Orders/Get')).toBe('acme.shop.Orders/Get');
        expect(wholeNameOf('')).toBeUndefined();
    });

    it('reads the message only of a definition that does not compile', () => {
        const facts = { contract: null, detail: 'a.proto:3', loading: false, revision: 0 };

        expect(grpcErrorDetail('grpc-contract', 'a.proto:3')).toBe('a.proto:3');
        expect(grpcErrorDetail('unknown', 'secret stack')).toBeUndefined();
        expect(grpcFailureLines({ ...facts, error: null }, String)).toEqual([]);
        expect(grpcFailureLines({ ...facts, error: 'unknown' }, String)).toEqual(['unknown']);
        expect(grpcFailureLines({ ...facts, error: 'grpc-contract' }, String)).toEqual([
            'grpc-contract',
            'a.proto:3',
        ]);
    });
});

describe('a line typed in the url bar (edited-url)', () => {
    it('keeps a gRPC address whole, and parts the query of the others', () => {
        const line = 'localhost:50051?x=1';

        expect(editedUrl(GRPC_RESOURCE, grpcRequest(), line)).toEqual({ url: line });
        expect(
            editedUrl(GRPC_RESOURCE, { ...grpcRequest(), kind: 'request' } as never, line),
        ).toMatchObject({ query: [{ key: 'x', value: '1' }], url: 'localhost:50051' });
    });
});
