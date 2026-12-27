// Who sends a saved message: `direction` as the tools of `message-tools.ts` and
// `socketio-message-tools.ts` take it (`message-inputs.ts`) and as `list_items` and `get_item`
// answer it.
import { initRepo } from '@mandor/git';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

const ID = z.object({ id: z.string() });

const WRITTEN = z.object({ id: z.string(), hash: z.string() });

const READ = z.object({ item: z.record(z.string(), z.unknown()) });

type Node = { id: string; direction?: string | undefined; children?: Node[] | undefined };

const NODE: z.ZodType<Node> = z.lazy(() =>
    z.object({
        id: z.string(),
        direction: z.string().optional(),
        children: z.array(NODE).optional(),
    }),
);

const LISTED = z.object({
    origins: z.array(z.object({ workspaces: z.array(z.object({ collections: z.array(NODE) })) })),
});

const KINDS = [
    ['WebSocket', 'create_message', 'update_message'],
    ['Socket.IO', 'create_socketio_message', 'update_socketio_message'],
] as const;

let fixture: CliFixture;
let session: McpSession;
let events: string;

beforeEach(async () => {
    fixture = await startCliFixture();
    session = await startMcpSession(fixture.appData);
    await initRepo(fixture.root);
    await initRepo(fixture.realtimeRoot);
    events = (await session.json('create_collection', { workspace: 'Chat', name: 'Events' }, ID))
        .id;
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

async function read(id: string): Promise<Record<string, unknown>> {
    return (await session.json('get_item', { id }, READ)).item;
}

/** What `list_items` says of the direction of each node under the collection, by id. */
async function listed(): Promise<Map<string, string | undefined>> {
    const { origins } = await session.json('list_items', { under: events }, LISTED);
    const found = new Map<string, string | undefined>();
    const pending = origins.flatMap(({ workspaces }) =>
        workspaces.flatMap(({ collections }) => collections),
    );

    for (const node of pending) {
        found.set(node.id, node.direction);
        pending.push(...(node.children ?? []));
    }

    return found;
}

describe.each(KINDS)('who sends a %s message', (_transport, create, update) => {
    async function created(fields: Record<string, unknown>): Promise<z.infer<typeof WRITTEN>> {
        return session.json(create, { parent: events, ...fields }, WRITTEN);
    }

    it('is kept and shown when it is the server', async () => {
        const made = await created({ name: 'welcome', direction: 'incoming' });

        expect(await read(made.id)).toMatchObject({ direction: 'incoming' });
        expect((await listed()).get(made.id)).toBe('incoming');
    });

    /** The client is what a message without the key says, as the import and the export read it. */
    it('is written by no key when it is the client', async () => {
        const made = await created({ name: 'join', direction: 'outgoing' });
        const unsaid = await created({ name: 'leave' });

        expect(await read(made.id)).not.toHaveProperty('direction');
        expect(await read(unsaid.id)).not.toHaveProperty('direction');
        expect((await listed()).get(made.id)).toBeUndefined();
    });

    it('stays when an update names other fields, and changes when it names this one', async () => {
        const made = await created({ name: 'welcome', direction: 'incoming' });
        const edited = await session.json(
            update,
            { id: made.id, expectedHash: made.hash, payload: 'hi', payloadType: 'text' },
            WRITTEN,
        );

        expect(await read(made.id)).toMatchObject({ direction: 'incoming', payload: 'hi' });

        await session.json(
            update,
            { id: made.id, expectedHash: edited.hash, direction: 'outgoing' },
            WRITTEN,
        );

        expect(await read(made.id)).not.toHaveProperty('direction');
    });

    it('is one of the two words', async () => {
        expect(
            await session.refusal(create, { parent: events, name: 'x', direction: 'server' }),
        ).toContain('direction');
    });
});
