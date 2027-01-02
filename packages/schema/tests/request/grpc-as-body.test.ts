import { describe, expect, it } from 'vitest';

import { grpcFieldsOf } from '../../src/request/grpc-as-body.js';

const CALL = { method: 'shop.Orders/Get', message: '{}' };
const BODY = { type: 'grpc', ...CALL };

describe('a gRPC call written as a body, as other formats are read', () => {
    it('becomes the call of a gRPC request, in its examples too, without an HTTP method', () => {
        const fields = {
            name: 'Get',
            method: 'POST',
            body: BODY,
            examples: [{ name: 'one', request: { body: BODY } }, { name: 'two' }],
        };

        expect(grpcFieldsOf(fields)).toEqual({
            name: 'Get',
            grpc: CALL,
            examples: [{ name: 'one', request: { grpc: CALL } }, { name: 'two' }],
        });
    });

    it('leaves an example with no call in its request as it was written', () => {
        const examples = [
            { name: 'empty', request: {} },
            { name: 'other', request: { body: { type: 'none' } } },
        ];

        expect(grpcFieldsOf({ body: BODY, examples })).toEqual({ grpc: CALL, examples });
    });

    it('says nothing of a request whose body is not a call', () => {
        expect(grpcFieldsOf({ body: { type: 'json', content: '{}' } })).toBeUndefined();
        expect(grpcFieldsOf({})).toBeUndefined();
    });
});
