import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createSendableItem, historyEntrySchema, type SendableItem } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { historyDraftOf } from '../../../../src/main/history/draft-of.js';
import { draftItemOf, grpcDraftItem } from '../../../../src/main/history/history-draft-item.js';
import { historyEntryOf } from '../../../../src/main/history/history-entry-of.js';
import { historyGrpcOf } from '../../../../src/main/history/history-grpc-of.js';
import { HISTORY_INLINE_BYTES } from '../../../../src/main/history/history-limits.js';
import { responseOf, sendOf } from './history-fixture.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-history-grpc-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

const METHOD = 'shop.Orders/Get';

function grpcItem(): SendableItem {
    return {
        ...createSendableItem({ kind: 'grpc', name: 'Get' }),
        kind: 'grpc',
        grpc: { method: METHOD, message: '{"id":"7"}' },
    };
}

/** The send of a gRPC call, as its dispatch tells it: the message, and its metadata as headers. */
function grpcSendOf(message: string, response = responseOf(null)) {
    const send = sendOf(root, 1, {
        bytes: new TextEncoder().encode(message),
        headers: [['x-tenant', 'acme']],
        response,
    });

    return { ...send, input: { ...send.input, request: grpcItem() } };
}

function place() {
    return { root, repo: root, readSecret: () => Promise.resolve(null) };
}

describe('the history of a gRPC call', () => {
    it('keeps the method beside the request, and nothing of it for HTTP', async () => {
        const entry = await historyEntryOf(root, grpcSendOf('{"id":"7"}'));

        expect(entry.request.grpc).toEqual({ method: METHOD });
        expect(entry.request.graphql).toBeUndefined();
        expect(historyEntrySchema.parse(entry)).toEqual(entry);
        expect(historyGrpcOf(sendOf(root, 2).input.request)).toBeUndefined();
    });

    it('stores a big answer under the type the app wrote it in', async () => {
        const text = 'x'.repeat(HISTORY_INLINE_BYTES + 1);
        const response = {
            ...responseOf({ kind: 'inline', encoding: 'utf8', text }),
            bodyType: 'application/json',
        };
        const entry = await historyEntryOf(root, grpcSendOf('{}', response));

        expect(entry.outcome).toMatchObject({
            response: { body: { kind: 'stored', contentType: 'application/json' } },
        });
    });

    it('opens again as a gRPC request with its method, message and metadata', async () => {
        const entry = await historyEntryOf(root, grpcSendOf('{"id":"7"}'));

        const { item, files } = await historyDraftOf(place(), entry);

        expect(item).toMatchObject({
            kind: 'grpc',
            url: 'http://localhost/pedidos',
            grpc: { method: METHOD, message: '{"id":"7"}' },
            headers: [{ key: 'x-tenant', value: 'acme', enabled: true }],
        });
        expect(files).toEqual([]);
    });

    it('keeps the definition its request named, and opens with it again', async () => {
        const send = grpcSendOf('{"id":"7"}');
        const request = {
            ...grpcItem(),
            grpc: { method: METHOD, message: '', definition: 'shop' },
        };
        const entry = await historyEntryOf(root, { ...send, input: { ...send.input, request } });

        expect(entry.request.grpc).toEqual({ method: METHOD, definition: 'shop' });
        expect(historyEntrySchema.parse(entry)).toEqual(entry);

        const { item } = await historyDraftOf(place(), entry);

        expect(item).toMatchObject({ grpc: { method: METHOD, definition: 'shop' } });
    });

    it('names no definition for a send its server described', async () => {
        const entry = await historyEntryOf(root, grpcSendOf('{}'));
        const { item } = await historyDraftOf(place(), entry);

        expect(item.kind === 'grpc' && 'definition' in item.grpc).toBe(false);
    });

    it('opens with no message when its body is gone', async () => {
        const entry = await historyEntryOf(root, grpcSendOf(''));

        const { item } = await historyDraftOf(place(), entry);

        expect(item).toMatchObject({ kind: 'grpc', grpc: { message: '' } });
    });

    it('builds the item of each kind from what was read back', () => {
        const address = {
            name: 'Sent',
            url: 'http://localhost',
            query: [],
            headers: [],
            pathParams: [],
            examples: [],
            settings: {},
            auth: { type: 'none' as const },
        };
        const request = { method: 'PUT', url: address.url, headers: [], body: null };

        expect(grpcDraftItem(address, { method: METHOD }, '{}')).toMatchObject({
            kind: 'grpc',
            grpc: { method: METHOD, message: '{}' },
        });
        expect(draftItemOf({ request, address, body: { type: 'none' } })).toMatchObject({
            kind: 'request',
            method: 'PUT',
        });
    });
});
