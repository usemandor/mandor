import { readFile } from 'node:fs/promises';

import { type GrpcRequestItem, parseGrpcRequestItem } from '@mandor/schema';
import { contentHashOf, itemFile, readItem } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, WORKSPACE } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { lastCommit, type McpSession, startMcpSession } from '../support/mcp-session.js';

const WRITTEN = z.object({ id: z.string(), hash: z.string(), committed: z.boolean() });

const CALL = { method: 'shop.Orders/Get', message: '{\n  "id": "1"\n}', deadlineMs: 5000 };

let fixture: CliFixture;
let session: McpSession;

const committed = committedFixtures('request', seedOrders);

beforeEach(async () => {
    fixture = await committed();
    session = await startMcpSession(fixture.appData);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

function pathOf(id: string): string {
    return id.replace(`${WORKSPACE}/`, '');
}

/** The gRPC request the app reads from the file of an id the tool answered. */
async function grpcAt(id: string): Promise<GrpcRequestItem> {
    return parseGrpcRequestItem(await readItem(fixture.root, WORKSPACE, pathOf(id)));
}

async function fileOf(id: string): Promise<string> {
    return readFile(itemFile(fixture.root, WORKSPACE, pathOf(id)), 'utf8');
}

async function created(): Promise<z.infer<typeof WRITTEN>> {
    return session.json(
        'create_grpc_request',
        {
            parent: 'payments/orders',
            name: 'Get order',
            url: 'localhost:50051',
            headers: [{ key: 'x-trace', value: '1' }],
            grpc: CALL,
        },
        WRITTEN,
    );
}

describe('registering gRPC requests from an agent', () => {
    it('makes a gRPC request the app reads, with its call', async () => {
        const written = await created();

        expect(written.committed).toBe(true);
        expect(written.hash).toBe(contentHashOf(await fileOf(written.id)));
        expect(await fileOf(written.id)).toContain('kind: grpc');
        expect(await grpcAt(written.id)).toMatchObject({
            name: 'Get order',
            url: 'localhost:50051',
            headers: [{ key: 'x-trace', value: '1', enabled: true }],
            pathParams: [],
            grpc: CALL,
        });
        expect(lastCommit(fixture.root)).toBe('create item Get order');
    });

    it('changes the call and keeps what was not sent', async () => {
        const written = await created();
        const updated = await session.json(
            'update_grpc_request',
            {
                id: written.id,
                expectedHash: written.hash,
                grpc: { method: 'shop.Orders/List', message: '{}' },
            },
            WRITTEN,
        );

        expect(await grpcAt(updated.id)).toMatchObject({
            url: 'localhost:50051',
            grpc: { method: 'shop.Orders/List', message: '{}' },
        });
    });

    it('refuses a block with a key the call does not have', async () => {
        const reason = await session.refusal('create_grpc_request', {
            parent: 'payments/orders',
            name: 'Wrong',
            grpc: { ...CALL, metadata: [] },
        });

        expect(reason).toContain('metadata');
    });

    it('reads the request back whole, and one field of it alone', async () => {
        const written = await created();
        const read = await session.json(
            'get_item',
            { id: written.id, fields: ['grpc'] },
            z.object({ item: z.object({ grpc: z.object({ method: z.string() }) }) }),
        );

        expect(read.item.grpc.method).toBe('shop.Orders/Get');
    });
    /** An example of a gRPC request changes its call, and has no body of HTTP to change. */
    it('keeps an example with its own call, and refuses a body for it', async () => {
        const written = await created();
        const example = {
            id: written.id,
            expectedHash: written.hash,
            name: 'Missing',
            status: '5',
            request: { grpc: { method: CALL.method, message: '{ "id": "0" }' } },
        };

        const saved = await session.json('save_example', example, WRITTEN);

        expect((await grpcAt(written.id)).examples).toMatchObject([
            { name: 'Missing', status: '5', request: { grpc: { message: '{ "id": "0" }' } } },
        ]);
        await expect(
            session.refusal('save_example', {
                ...example,
                expectedHash: saved.hash,
                request: { body: { type: 'text', content: 'x' } },
            }),
        ).resolves.toContain('grpc');
    });
});
