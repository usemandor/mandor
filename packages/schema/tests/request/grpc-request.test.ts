import { describe, expect, it } from 'vitest';

import { collectionItemExamples } from '../../src/collection/collection-item-examples.js';
import { collectionItemMark } from '../../src/collection/collection-item-mark.js';
import { itemBodyProblem } from '../../src/collection/item-bodies.js';
import { FormatError } from '../../src/format/format-error.js';
import { grpcBlockSchema } from '../../src/grpc/grpc-block.js';
import { createSendableItem } from '../../src/request/create-sendable-item.js';
import { GRPC_REQUEST_ITEM_KIND } from '../../src/request/grpc-request-item-kind.js';
import type { GrpcRequestItem } from '../../src/request/grpc-request-item.js';
import { grpcRequestItemSchema } from '../../src/request/grpc-request-item-schema.js';
import { httpSendOf, isSentOverHttp } from '../../src/request/http-send.js';
import { parseGrpcRequestItem } from '../../src/request/parse-grpc-request-item.js';
import { sendableItemBody } from '../../src/request/sendable-item-body.js';
import { GRPC_MARK, sendableItemMark } from '../../src/request/sendable-item-mark.js';

const body = {
    url: 'localhost:50051',
    headers: [{ key: 'x-team', value: 'core', enabled: true }],
    grpc: { method: 'shop.Orders/Get', message: '{"id":"7"}', definition: 'orders' },
};

const item = { kind: 'grpc', name: 'Get order', tags: [], body };

describe('the gRPC request of the collection', () => {
    it('reads the call, its definition and the metadata, without the kind', () => {
        const read: GrpcRequestItem = parseGrpcRequestItem(item);

        expect(read).toMatchObject({ name: 'Get order', url: 'localhost:50051', grpc: body.grpc });
        expect('kind' in read).toBe(false);
        expect('method' in read).toBe(false);
    });

    it('refuses the item of another kind', () => {
        expect(() => parseGrpcRequestItem({ ...item, kind: 'request' })).toThrow(FormatError);
    });

    it('starts with no method nor message picked', () => {
        const made = createSendableItem({ kind: GRPC_REQUEST_ITEM_KIND, name: 'New' });

        expect(made).toMatchObject({ grpc: { method: '', message: '' } });
        expect(grpcRequestItemSchema.parse({ name: 'x' }).grpc).toEqual({
            method: '',
            message: '',
        });
    });

    it('refuses a deadline or a wait that is not a positive time', () => {
        expect(grpcBlockSchema.safeParse({ deadlineMs: 0 }).success).toBe(false);
        expect(grpcBlockSchema.safeParse({ connectTimeoutMs: -1 }).success).toBe(false);
        expect(grpcBlockSchema.safeParse({ keepaliveMs: 30_000 }).success).toBe(true);
    });

    it('writes the call where a request writes method and body', () => {
        const written = sendableItemBody({ ...parseGrpcRequestItem(item), kind: 'grpc' });

        expect(written['grpc']).toEqual(body.grpc);
        expect(written).not.toHaveProperty('method');
        expect(written).not.toHaveProperty('body');
        expect(itemBodyProblem('grpc', body)).toBeUndefined();
        expect(itemBodyProblem('grpc', { grpc: { method: 5 } })).toContain('body.grpc.method');
    });

    it('leaves as a POST whose body is the call, examples included', () => {
        const example = {
            name: 'Missing',
            status: '5',
            contentType: 'application/json',
            body: '{}',
            request: { grpc: { method: 'shop.Orders/Get', message: '{"id":"0"}' } },
        };
        const send = httpSendOf({
            ...grpcRequestItemSchema.parse({ ...body, name: 'x', examples: [example] }),
            kind: 'grpc',
        });

        expect(send.method).toBe('POST');
        expect(send.body).toEqual({ type: 'grpc', ...body.grpc });
        expect(send.examples[0]?.request).toEqual({
            body: { type: 'grpc', method: 'shop.Orders/Get', message: '{"id":"0"}' },
        });
        expect(send).not.toHaveProperty('grpc');
        expect(isSentOverHttp('grpc')).toBe(true);
    });

    it('wears its mark and lists its examples in the tree, gRPC codes included', () => {
        const examples = [
            { name: 'OK', status: '0' },
            { name: 'Gone', status: '16' },
        ];
        const tree = { ...item, body: { ...body, examples } };

        expect(collectionItemMark(item)).toBe(GRPC_MARK);
        expect(sendableItemMark({ ...parseGrpcRequestItem(item), kind: 'grpc' })).toBe('GRPC');
        expect(collectionItemExamples(tree)?.map((each) => each.mark)).toEqual(['0', '16']);
    });
});
