import { listGrpcDefinitions } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, WORKSPACE } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

const SAVED = z.object({ id: z.string(), hash: z.string() });

const FILE = {
    path: 'shop.proto',
    text: 'syntax = "proto3"; service S { rpc Get (M) returns (M); } message M {}',
};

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

describe('the save and the delete of a kept document (held-document-writes)', () => {
    it('takes away only a document that still says what the agent read', async () => {
        const files = { workspace: WORKSPACE, name: 'Shop', files: [FILE] };
        const { id, hash } = await session.json('save_grpc_definition', files, SAVED);
        const asked = { workspace: WORKSPACE, id, expectedHash: hash };

        await session.json(
            'save_grpc_definition',
            { ...asked, name: 'Store' },
            z.object({ id: z.string() }),
        );
        const stale = await session.call('delete_grpc_definition', asked);

        expect(stale.isError).toBe(true);
        await expect(listGrpcDefinitions(fixture.root, WORKSPACE)).resolves.toMatchObject({
            definitions: [{ id }],
        });
    });
});
