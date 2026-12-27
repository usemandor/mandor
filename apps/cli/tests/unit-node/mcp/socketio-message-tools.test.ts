import { initRepo } from '@mandor/git';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, startCliFixture } from '../support/cli-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

const WRITTEN = z.object({ id: z.string(), hash: z.string() });

const READ = z.object({ hash: z.string(), item: z.record(z.string(), z.unknown()) });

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

async function created(fields: Record<string, unknown>): Promise<z.infer<typeof WRITTEN>> {
    return session.json('create_socketio_message', { parent: events, ...fields }, WRITTEN);
}

async function itemOf(id: string): Promise<Record<string, unknown>> {
    return (await session.json('get_item', { id }, READ)).item;
}

describe('registering Socket.IO messages from an agent', () => {
    it('keeps the event and the acknowledgement the message asks for', async () => {
        const made = await created({
            name: 'Join',
            event: 'room:join',
            expectAck: { enabled: true, timeoutMs: 500 },
        });

        expect(await itemOf(made.id)).toMatchObject({
            kind: 'socketio',
            name: 'Join',
            event: 'room:join',
            expectAck: { enabled: true, timeoutMs: 500 },
        });
    });

    /** The name is the event then: writing it twice would leave a rename emitting the old one. */
    it('writes no event when it is the name of the message', async () => {
        const made = await created({ name: 'room:join', event: 'room:join' });

        expect(await itemOf(made.id)).not.toHaveProperty('event');
    });

    it('changes only the fields an update names', async () => {
        const made = await created({ name: 'Join', event: 'room:join' });

        await session.json(
            'update_socketio_message',
            { id: made.id, expectedHash: made.hash, payload: 'hello', payloadType: 'text' },
            WRITTEN,
        );

        expect(await itemOf(made.id)).toMatchObject({ event: 'room:join', payload: 'hello' });
    });

    it('refuses to write one kind of message with the tool of the other', async () => {
        const made = await created({ name: 'Join' });

        expect(
            await session.refusal('update_message', { id: made.id, expectedHash: made.hash }),
        ).toContain('not a message');
    });

    it('takes away with null what a message said about itself', async () => {
        const made = await created({
            name: 'Join',
            event: 'room:join',
            expectAck: { enabled: true, timeoutMs: 500 },
            schema: '{\n  "type": "object"\n}',
            description: 'Enters a room.',
        });

        await session.json(
            'update_socketio_message',
            {
                id: made.id,
                expectedHash: made.hash,
                event: null,
                expectAck: null,
                schema: null,
                description: null,
            },
            WRITTEN,
        );

        const item = await itemOf(made.id);

        for (const field of ['event', 'expectAck', 'schema', 'description']) {
            expect(item).not.toHaveProperty(field);
        }
    });
});
