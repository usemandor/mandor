import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { initRepo } from '@mandor/git';
import { collectionDir } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, startCliFixture } from '../support/cli-fixture.js';
import { lastCommit, type McpSession, startMcpSession } from '../support/mcp-session.js';

const WRITTEN = z.object({ id: z.string(), hash: z.string(), committed: z.boolean() });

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

describe('registering messages from an agent', () => {
    it('makes a message the app reads, and saves it in the history of the origin', async () => {
        const written = await session.json(
            'create_message',
            { parent: events, name: 'Join', channel: 'room:join', payload: '{"room":"{{room}}"}' },
            WRITTEN,
        );
        const read = await session.json('get_item', { id: written.id }, READ);

        expect(written.committed).toBe(true);
        expect(read).toEqual({
            hash: written.hash,
            item: expect.objectContaining({
                kind: 'message',
                name: 'Join',
                channel: 'room:join',
                payload: '{\n  "room": "{{room}}"\n}',
                payloadType: 'json',
            }) as unknown,
        });
        expect(lastCommit(fixture.realtimeRoot)).toBe('create item Join');
    });

    it('changes only the fields an update names, with the hash it read', async () => {
        const made = await session.json(
            'create_message',
            { parent: events, name: 'Join', channel: 'room:join' },
            WRITTEN,
        );
        const updated = await session.json(
            'update_message',
            { id: made.id, expectedHash: made.hash, payload: 'hello', payloadType: 'text' },
            WRITTEN,
        );
        const read = await session.json('get_item', { id: made.id }, READ);

        expect(read.item).toMatchObject({
            name: 'Join',
            channel: 'room:join',
            payload: 'hello',
            payloadType: 'text',
        });
        expect(updated.hash).toBe(read.hash);
        expect(lastCommit(fixture.realtimeRoot)).toBe('update item Join');
    });

    /** A channel of only spaces is a field left half typed: the app would not read the file. */
    it('refuses a message the app would not read, naming the field', async () => {
        const answer = await session.call('create_message', {
            parent: events,
            name: 'Blank',
            channel: '   ',
        });

        expect(answer.isError).toBe(true);
        expect(answer.text).toContain('channel');
        expect((await session.call('list_items', { workspace: 'Chat' })).text).not.toContain(
            'Blank',
        );
    });

    it('refuses to put a message where requests go', async () => {
        expect(
            await session.refusal('create_message', { parent: 'payments/orders', name: 'X' }),
        ).toContain('holds requests');
    });

    it('refuses to write a request as a message, or a message as a request', async () => {
        const made = await session.json(
            'create_message',
            { parent: events, name: 'Join' },
            WRITTEN,
        );
        const request = await session.json('get_item', { id: 'payments/orders/create' }, READ);

        expect(
            await session.refusal('update_message', {
                id: 'payments/orders/create',
                expectedHash: request.hash,
            }),
        ).toContain('holds requests');
        expect(
            await session.refusal('update_request', { id: made.id, expectedHash: made.hash }),
        ).toContain('holds messages');
    });

    it('refuses to turn an item of another kind into a message', async () => {
        const path = events.replace('chat/', '');

        await writeFile(
            join(collectionDir(fixture.realtimeRoot, 'chat'), path, 'note.yaml'),
            'kind: note\nname: Note\n',
        );

        const note = `${events}/note`;
        const { hash } = await session.json('get_item', { id: note }, READ);

        expect(await session.refusal('update_message', { id: note, expectedHash: hash })).toContain(
            'is a note, not a message',
        );
    });
});
