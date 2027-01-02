import { MAX_SCHEMA_BYTES } from '@mandor/graphql';
import { listGrpcDefinitions, readGrpcDefinition } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { grpcContractOfFiles } from '../../../src/mcp/held-grpc-definition.js';
import { type CliFixture, seedOrders, WORKSPACE } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { lastCommit, type McpSession, startMcpSession } from '../support/mcp-session.js';

const SAVED = z.object({ id: z.string(), hash: z.string(), committed: z.boolean() });

const FILE = {
    path: 'shop.proto',
    text: [
        'syntax = "proto3";',
        'package shop;',
        'service Orders { rpc Get (Ask) returns (Ask); rpc Watch (Ask) returns (stream Ask); }',
        'message Ask { string id = 1; }',
        '',
    ].join('\n'),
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

async function saved(): Promise<z.infer<typeof SAVED>> {
    return session.json(
        'save_grpc_definition',
        { workspace: WORKSPACE, name: 'Shop', files: [FILE] },
        SAVED,
    );
}

const LISTED = z.object({
    definitions: z.array(z.object({ id: z.string(), name: z.string(), hash: z.string() })),
});

const HELD = z.object({
    files: z.array(z.object({ path: z.string(), text: z.string() })),
    methods: z.array(z.object({ method: z.string(), kind: z.string() })),
});

describe('keeping gRPC definitions from an agent', () => {
    it('keeps the texts, and reads them back with the methods they declare', async () => {
        const written = await saved();

        expect(written.committed).toBe(true);
        expect(lastCommit(fixture.root)).toBe('add grpc definition Shop');
        await expect(
            readGrpcDefinition(fixture.root, WORKSPACE, written.id),
        ).resolves.toMatchObject({ name: 'Shop', files: [FILE] });

        const listed = await session.json(
            'list_grpc_definitions',
            { workspace: WORKSPACE },
            LISTED,
        );
        const held = await session.json(
            'list_grpc_definitions',
            { workspace: WORKSPACE, id: written.id },
            HELD,
        );

        expect(listed.definitions).toEqual([{ id: written.id, name: 'Shop', hash: written.hash }]);
        expect(held.files).toEqual([FILE]);
        expect(held.methods).toEqual([
            { method: 'shop.Orders/Get', kind: 'unary' },
            { method: 'shop.Orders/Watch', kind: 'server' },
        ]);
    });

    it('refuses texts that read as no contract, saying where, and keeps nothing', async () => {
        const reason = await session.refusal('save_grpc_definition', {
            workspace: WORKSPACE,
            name: 'Broken',
            files: [{ path: 'broken.proto', text: 'syntax = "proto3";\nmessage {' }],
        });

        expect(reason).toContain('broken.proto');
        await expect(listGrpcDefinitions(fixture.root, WORKSPACE)).resolves.toMatchObject({
            definitions: [],
        });
    });

    it('changes only over what was read, and deletes the same way', async () => {
        const written = await saved();
        const renamed = await session.json(
            'save_grpc_definition',
            { workspace: WORKSPACE, id: written.id, expectedHash: written.hash, name: 'Store' },
            SAVED,
        );
        const stale = await session.refusal('delete_grpc_definition', {
            workspace: WORKSPACE,
            id: written.id,
            expectedHash: written.hash,
        });

        expect(stale).toContain('changed');
        await session.json(
            'delete_grpc_definition',
            { workspace: WORKSPACE, id: written.id, expectedHash: renamed.hash },
            z.object({ deleted: z.string() }),
        );
        await expect(listGrpcDefinitions(fixture.root, WORKSPACE)).resolves.toMatchObject({
            definitions: [],
        });
    });
});

describe('the files of a definition before they are kept', () => {
    it('are refused over the size the app keeps, before they are read', async () => {
        const text = ' '.repeat(MAX_SCHEMA_BYTES + 1);

        await expect(grpcContractOfFiles([{ path: 'huge.proto', text }])).rejects.toThrow(
            'nothing was saved',
        );
    });
});
