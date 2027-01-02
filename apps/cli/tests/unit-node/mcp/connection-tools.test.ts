import { readFile, writeFile } from 'node:fs/promises';

import { connectionFile, readConnection } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import type { CliFixture } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { lastCommit, type McpSession, startMcpSession } from '../support/mcp-session.js';

const WRITTEN = z.object({ id: z.string(), hash: z.string(), committed: z.boolean() });

const LISTED = z.object({
    connections: z.array(z.object({ id: z.string(), hash: z.string() })),
});

let fixture: CliFixture;
let session: McpSession;

const committed = committedFixtures('realtime');

beforeEach(async () => {
    fixture = await committed();
    session = await startMcpSession(fixture.appData);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

/** The connection the app reads from the file of an id the tool answered. */
async function connectionAt(id: string): ReturnType<typeof readConnection> {
    return readConnection(fixture.realtimeRoot, 'chat', id.replace('chat/', ''));
}

async function live(): Promise<z.infer<typeof WRITTEN>> {
    return session.json(
        'create_connection',
        {
            workspace: 'Chat',
            name: 'Live',
            url: 'wss://chat.test/socket',
            headers: [{ key: 'Authorization', value: 'Bearer {{token}}' }],
        },
        WRITTEN,
    );
}

describe('registering connections from an agent', () => {
    it('makes a connection the app reads, listed with the hash it answered', async () => {
        const written = await live();
        const listed = await session.json('list_connections', { workspace: 'Chat' }, LISTED);

        expect(written.committed).toBe(true);
        expect(listed.connections).toEqual([
            expect.objectContaining({ id: written.id, hash: written.hash }),
        ]);
        expect(await connectionAt(written.id)).toMatchObject({
            name: 'Live',
            transport: 'websocket',
            url: 'wss://chat.test/socket',
            headers: [{ key: 'Authorization', value: 'Bearer {{token}}', enabled: true }],
            environmentId: null,
        });
        expect(lastCommit(fixture.realtimeRoot)).toBe('create connection Live');
    });

    it('says which connections already had the name of a new one', async () => {
        const first = await live();
        const second = await session.json(
            'create_connection',
            { workspace: 'Chat', name: 'Live', url: 'wss://chat.test/socket' },
            WRITTEN.extend({ sameNameAs: z.array(z.string()) }),
        );

        expect(second.sameNameAs).toEqual([first.id]);
    });

    it('makes a GraphQL connection with the settings of its protocol, which the app reads', async () => {
        const graphql = {
            protocol: 'graphql-transport-ws',
            connectionParams: '{"token":"{{token}}"}',
            ackTimeoutMs: 5000,
        };
        const written = await session.json(
            'create_connection',
            {
                workspace: 'Chat',
                name: 'Stars',
                transport: 'graphql',
                url: 'wss://api.test/graphql',
                graphql,
            },
            WRITTEN,
        );

        expect(await connectionAt(written.id)).toMatchObject({
            name: 'Stars',
            transport: 'graphql',
            url: 'wss://api.test/graphql',
            graphql,
        });
    });

    it('changes the GraphQL settings of a connection whole, and keeps the rest', async () => {
        const made = await session.json(
            'create_connection',
            {
                workspace: 'Chat',
                name: 'Stars',
                transport: 'graphql',
                url: 'ws://api.test/graphql',
            },
            WRITTEN,
        );

        await session.json(
            'update_connection',
            { id: made.id, expectedHash: made.hash, graphql: { protocol: 'graphql-ws' } },
            WRITTEN,
        );

        expect(await connectionAt(made.id)).toMatchObject({
            name: 'Stars',
            url: 'ws://api.test/graphql',
            graphql: { protocol: 'graphql-ws' },
        });
    });

    it('tells a GraphQL connection that dials a socket the scheme it needs', async () => {
        const refusal = await session.refusal('create_connection', {
            workspace: 'Chat',
            name: 'Stars',
            transport: 'graphql',
            url: 'https://api.test/graphql',
        });

        expect(refusal).toContain('graphql dials ws://, wss://');
    });

    it('changes only the fields an update names, and keeps the rest', async () => {
        const { id, hash } = await live();
        const updated = await session.json(
            'update_connection',
            { id, expectedHash: hash, transport: 'socketio', url: 'https://chat.test' },
            WRITTEN,
        );

        expect(await connectionAt(id)).toMatchObject({
            name: 'Live',
            transport: 'socketio',
            url: 'https://chat.test',
            headers: [{ key: 'Authorization', value: 'Bearer {{token}}', enabled: true }],
        });
        expect(updated.hash).not.toBe(hash);
        expect(lastCommit(fixture.realtimeRoot)).toBe('update connection Live');
    });

    it('completes an address sent with no scheme as the app does, by the type it has', async () => {
        const made = await session.json(
            'create_connection',
            { workspace: 'Chat', name: 'Plant', transport: 'mqtt', url: 'localhost:1883' },
            WRITTEN,
        );

        const { id, hash } = await live();

        await session.json(
            'update_connection',
            { id, expectedHash: hash, url: 'WSS://chat.test/other' },
            WRITTEN,
        );

        expect(await connectionAt(made.id)).toMatchObject({ url: 'mqtt://localhost:1883' });
        expect(await connectionAt(id)).toMatchObject({ url: 'wss://chat.test/other' });
    });

    /** The scheme belongs to the transport; the refusal says so, or the agent guesses again. */
    it('refuses a url its transport does not dial, saying which schemes each one takes', async () => {
        const created = await session.call('create_connection', {
            workspace: 'Chat',
            name: 'Wrong',
            url: 'https://chat.test',
        });
        const { id, hash } = await live();
        const updated = await session.call('update_connection', {
            id,
            expectedHash: hash,
            url: 'https://chat.test',
        });

        for (const answer of [created, updated]) {
            expect(answer.isError).toBe(true);
            expect(answer.text).toContain('websocket dials ws://, wss://');
            expect(answer.text).toContain('mqtt dials mqtt://, mqtts://, ws://, wss://');
        }

        expect(await connectionAt(id)).toMatchObject({ url: 'wss://chat.test/socket' });
    });

    it('refuses an auth with a key no scheme lists, naming the key', async () => {
        const answer = await session.call('create_connection', {
            workspace: 'Chat',
            name: 'Typo',
            url: 'wss://chat.test/socket',
            auth: { type: 'bearer', token: 't', prefx: 'Token' },
        });

        expect(answer.isError).toBe(true);
        expect(answer.text).toContain('prefx');
    });

    it('writes everything the dialog of the app edits, and takes it away with null', async () => {
        const settings = {
            autoConnect: true,
            websocket: { subprotocols: ['chat.v1'], verifyCertificate: false },
            socketio: { namespace: '/chat', version: 'v4', auth: { token: '{{token}}' } },
            retry: { attempts: 3, initialWaitMs: 100, maximumWaitMs: 1000, spread: 0 },
            keepalive: { enabled: false },
            handshake: { timeoutMs: 1000, encodeUrl: false },
            description: 'The live feed.',
            auth: { type: 'bearer', token: '{{token}}' },
        };
        const { id } = await session.json(
            'create_environment',
            { workspace: 'Chat', name: 'Laptop' },
            z.object({ id: z.string() }),
        );
        const made = await session.json(
            'create_connection',
            {
                workspace: 'Chat',
                name: 'Full',
                url: 'wss://chat.test/socket',
                params: [{ key: 'room', value: 'a' }],
                environment: 'Laptop',
                ...settings,
            },
            WRITTEN,
        );

        expect(await connectionAt(made.id)).toMatchObject({ ...settings, environmentId: id });

        const removed = Object.fromEntries(Object.keys(settings).map((key) => [key, null]));

        await session.json(
            'update_connection',
            { id: made.id, expectedHash: made.hash, environment: null, params: [], ...removed },
            WRITTEN,
        );

        const read = await connectionAt(made.id);

        expect(read).toMatchObject({ name: 'Full', environmentId: null });
        expect(Object.keys(read).filter((key) => key in settings)).toEqual([]);
    });

    it('refuses a setting it does not have, naming the key', async () => {
        const refusal = await session.refusal('create_connection', {
            workspace: 'Chat',
            name: 'Typo',
            url: 'wss://chat.test/socket',
            websocket: { subprotocol: 'chat.v1' },
        });

        expect(refusal).toContain('subprotocol');
    });

    it('writes nothing when the connection changed since the agent read it', async () => {
        const { id, hash } = await live();
        const file = connectionFile(fixture.realtimeRoot, 'chat', id.replace('chat/', ''));

        await writeFile(file, (await readFile(file, 'utf8')).replace('chat.test', 'app.test'));

        const answer = await session.call('update_connection', {
            id,
            expectedHash: hash,
            name: 'Agent',
        });

        expect(answer.isError).toBe(true);
        expect(answer.text).toContain('changed since');
        expect(await connectionAt(id)).toMatchObject({
            name: 'Live',
            url: 'wss://app.test/socket',
        });
    });

    it('refuses a connection in a workspace of Request', async () => {
        const answer = await session.call('create_connection', {
            workspace: 'Payments',
            name: 'Live',
            url: 'wss://chat.test',
        });

        expect(answer.isError).toBe(true);
        expect(answer.text).toContain('holds requests');
    });
});
