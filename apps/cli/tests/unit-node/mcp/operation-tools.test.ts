import { initRepo } from '@mandor/git';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, startCliFixture } from '../support/cli-fixture.js';
import { lastCommit, type McpSession, startMcpSession } from '../support/mcp-session.js';

const WRITTEN = z.object({ id: z.string(), hash: z.string(), committed: z.boolean() });

const READ = z.object({ hash: z.string(), item: z.record(z.string(), z.unknown()) });

const COUNT = {
    query: 'subscription Count($to: Int!) { count(to: $to) }',
    variables: '{\n  "to": 3\n}',
    operationName: 'Count',
};

let fixture: CliFixture;
let session: McpSession;
let events: string;

beforeEach(async () => {
    fixture = await startCliFixture();
    session = await startMcpSession(fixture.appData);
    await seedOrders(fixture);
    await initRepo(fixture.root);
    await initRepo(fixture.realtimeRoot);
    events = (
        await session.json(
            'create_collection',
            { workspace: 'Chat', name: 'Events' },
            z.object({ id: z.string() }),
        )
    ).id;
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

describe('registering GraphQL operations from an agent', () => {
    it('makes an operation the app reads, listed as one, and saves it in the history', async () => {
        const written = await session.json(
            'create_graphql_operation',
            { parent: events, name: 'Count', graphql: COUNT, description: 'Counts to three' },
            WRITTEN,
        );
        const read = await session.json('get_item', { id: written.id }, READ);
        const listed = await session.call('list_items', { workspace: 'Chat' });

        expect(written.committed).toBe(true);
        expect(read).toEqual({
            hash: written.hash,
            item: expect.objectContaining({
                kind: 'operation',
                name: 'Count',
                graphql: COUNT,
                description: 'Counts to three',
            }) as unknown,
        });
        expect(listed.text).toContain('"itemKind":"operation"');
        expect(lastCommit(fixture.realtimeRoot)).toBe('create item Count');
    });

    it('starts from an empty query when a new operation names none', async () => {
        const written = await session.json(
            'create_graphql_operation',
            { parent: events, name: 'Blank' },
            WRITTEN,
        );
        const read = await session.json('get_item', { id: written.id }, READ);

        expect(read.item['graphql']).toEqual({ query: '', variables: '' });
    });

    it('changes only the fields an update names, with the hash it read', async () => {
        const made = await session.json(
            'create_graphql_operation',
            { parent: events, name: 'Count', graphql: COUNT, description: 'Counts' },
            WRITTEN,
        );
        const updated = await session.json(
            'update_graphql_operation',
            { id: made.id, expectedHash: made.hash, description: 'Counts to three' },
            WRITTEN,
        );
        const read = await session.json('get_item', { id: made.id }, READ);

        expect(read.item).toMatchObject({
            name: 'Count',
            graphql: COUNT,
            description: 'Counts to three',
        });
        expect(updated.hash).toBe(read.hash);
        expect(lastCommit(fixture.realtimeRoot)).toBe('update item Count');
    });

    it('refuses a stale hash and keeps what was saved since', async () => {
        const made = await session.json(
            'create_graphql_operation',
            { parent: events, name: 'Count', graphql: COUNT },
            WRITTEN,
        );

        await session.json(
            'update_graphql_operation',
            { id: made.id, expectedHash: made.hash, name: 'Counter' },
            WRITTEN,
        );

        const answer = await session.call('update_graphql_operation', {
            id: made.id,
            expectedHash: made.hash,
            name: 'Other',
        });

        expect(answer.isError).toBe(true);
        expect((await session.json('get_item', { id: made.id }, READ)).item['name']).toBe(
            'Counter',
        );
    });

    it('refuses to put an operation where requests go', async () => {
        expect(
            await session.refusal('create_graphql_operation', {
                parent: 'payments/orders',
                name: 'X',
            }),
        ).toContain('holds requests');
    });

    it('refuses to write a message as an operation, or an operation as a message', async () => {
        const operation = await session.json(
            'create_graphql_operation',
            { parent: events, name: 'Count' },
            WRITTEN,
        );
        const message = await session.json(
            'create_message',
            { parent: events, name: 'Join' },
            WRITTEN,
        );

        expect(
            await session.refusal('update_message', {
                id: operation.id,
                expectedHash: operation.hash,
            }),
        ).toContain('is an operation, not a message');
        expect(
            await session.refusal('update_graphql_operation', {
                id: message.id,
                expectedHash: message.hash,
            }),
        ).toContain('is a message, not an operation');
    });
});
