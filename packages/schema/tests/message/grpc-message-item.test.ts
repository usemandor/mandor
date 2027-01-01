import { describe, expect, it } from 'vitest';

import { FormatError, type CollectionItem } from '../../src/index.js';
import { createGrpcMessageItem } from '../../src/message/create-grpc-message-item.js';
import { grpcMessageItemBody } from '../../src/message/grpc-message-item-body.js';
import { GRPC_MESSAGE_ITEM_KIND } from '../../src/message/grpc-message-item-kind.js';
import { grpcMessageItemSchema } from '../../src/message/grpc-message-item-schema.js';
import type { GrpcMessageItem } from '../../src/message/grpc-message-item.js';
import { parseGrpcMessageItem } from '../../src/message/parse-grpc-message-item.js';

const FULL: GrpcMessageItem = {
    name: 'Hello',
    method: 'grpc.examples.echo.Echo/BidirectionalStreamingEcho',
    payload: '{"message":"hi"}',
    payloadType: 'json',
};

function itemOf(body: Record<string, unknown>): CollectionItem {
    return { kind: GRPC_MESSAGE_ITEM_KIND, name: 'Hello', tags: [], body };
}

describe('the gRPC message', () => {
    it('is made out of nothing but a name', () => {
        expect(createGrpcMessageItem({ name: 'Hello' })).toEqual({
            name: 'Hello',
            payload: '',
            payloadType: 'json',
            schema: '',
        });
    });

    it('comes back from its item as it was written', () => {
        expect(parseGrpcMessageItem(itemOf(grpcMessageItemBody(FULL)))).toEqual({
            ...FULL,
            schema: '',
        });
    });

    it('writes no blank method', () => {
        const body = grpcMessageItemBody({
            name: 'Hello',
            method: ' ',
            payload: '',
            payloadType: 'json',
        });

        expect(body['method']).toBeUndefined();
    });

    it.each([{ method: '  ' }, { method: 3 }])('refuses %j', (wrong) => {
        expect(grpcMessageItemSchema.safeParse({ ...FULL, ...wrong }).success).toBe(false);
        expect(() => parseGrpcMessageItem(itemOf({ ...FULL, ...wrong }))).toThrow(FormatError);
    });
});
