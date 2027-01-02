import { describe, expect, it } from 'vitest';

import { grpcErrorDetail, grpcFailureLines } from '../../src/lib/grpc-error-detail.js';
import { shortNameOf, wholeNameOf } from '../../src/lib/grpc-method-said.js';
import {
    grpcMessageSchemaOf,
    grpcMethodIn,
    grpcServicesMatching,
    grpcServicesShown,
    messageForMethod,
} from '../../src/lib/grpc-methods.js';
import { CONTRACT, GET_ORDER, WATCH_ORDERS } from '../support/contract.js';

describe('the methods of a gRPC contract (grpc-methods)', () => {
    it('finds the method a block names, and none it does not have', () => {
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
            comment: '',
        }));
        const { services: shown, hidden } = grpcServicesShown(services, '');

        expect(shown.map((service) => service.methods.length)).toEqual([60, 40]);
        expect(hidden).toBe(20);
        expect(grpcServicesShown(services, 'get59')).toMatchObject({ hidden: 0 });
    });

    it('brings the example of a method, and never writes over what the person wrote', () => {
        const empty = { message: '', method: '' };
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

describe('what is said of a method and of a failure', () => {
    it('says the service and the method in the button, and the path on hover', () => {
        expect(shortNameOf('acme.shop.Orders/Get', 'Choose')).toBe('Orders/Get');
        expect(shortNameOf('', 'Choose')).toBe('Choose');
        expect(wholeNameOf('acme.shop.Orders/Get')).toBe('acme.shop.Orders/Get');
        expect(wholeNameOf('')).toBeUndefined();
    });

    it('reads the message of a definition that does not compile and of a refusal', () => {
        const facts = { contract: null, detail: 'a.proto:3', loading: false, revision: 0 };

        expect(grpcErrorDetail('grpc-contract', 'a.proto:3')).toBe('a.proto:3');
        expect(grpcErrorDetail('grpc-reflection', 'denied')).toBe('denied');
        // Its own words say it all: the server was asked and has nothing to say.
        expect(grpcErrorDetail('grpc-no-reflection', 'no reflection')).toBeUndefined();
        expect(grpcErrorDetail('unknown', 'secret stack')).toBeUndefined();
        expect(grpcFailureLines({ ...facts, error: null }, String)).toEqual([]);
        expect(grpcFailureLines({ ...facts, error: 'unknown' }, String)).toEqual(['unknown']);
        expect(grpcFailureLines({ ...facts, error: 'grpc-contract' }, String)).toEqual([
            'grpc-contract',
            'a.proto:3',
        ]);
    });
});
