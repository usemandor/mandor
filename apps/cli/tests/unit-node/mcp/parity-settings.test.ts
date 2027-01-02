import {
    connectionFieldsSchema,
    environmentSchema,
    globalsSchema,
    variableSchema,
    workspaceSchema,
} from '@mandor/schema';
import { loadRepo, readConnection, readEnvironment, readGlobals } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import type { CliFixture } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

/** What `workspace-inputs`, `connection-inputs` and the variables of a tool take, read back. */
const HASHED = z.object({ id: z.string(), hash: z.string() });
const AUTH = { type: 'bearer', token: '{{token}}' };
const VARIABLE = { name: 'host', value: 'chat.test', enabled: false, secret: false };

let fixture: CliFixture;
let session: McpSession;

const committed = committedFixtures('both');

beforeEach(async () => {
    fixture = await committed();
    session = await startMcpSession(fixture.appData);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

/** A new environment of the Realtime workspace, with one variable. */
async function environment(): Promise<z.infer<typeof HASHED>> {
    const args = { workspace: 'Chat', name: 'Laptop', variables: [VARIABLE] };

    return session.json('create_environment', args, HASHED);
}

describe('what the tools of the settings are sent is what the file keeps', () => {
    it('keeps every field of a workspace', async () => {
        const made = await session.json(
            'create_workspace',
            { origin: 'Local', app: 'realtime', name: 'Feed' },
            HASHED,
        );
        const { id } = await session.json(
            'create_environment',
            { workspace: made.id, name: 'Laptop' },
            HASHED,
        );
        const sent = { name: 'Live feed', auth: AUTH, defaultEnvironment: id };

        await session.json(
            'update_workspace',
            { workspace: made.id, expectedHash: made.hash, ...sent },
            HASHED,
        );

        const { workspaces } = await loadRepo(fixture.realtimeRoot);
        const skipped = ['id', 'kind', 'importOrigin'];

        expect(workspaces.find((workspace) => workspace.id === made.id)).toMatchObject(sent);
        expect(
            Object.keys(workspaceSchema.shape).filter(
                (key) => !skipped.includes(key) && !(key in sent),
            ),
        ).toEqual([]);
    });

    it('keeps every field of a connection', async () => {
        const { id: environmentId } = await environment();
        const sent = {
            name: 'Full',
            url: 'wss://chat.test/socket',
            transport: 'websocket',
            headers: [{ key: 'X-Trace', value: '1', enabled: false }],
            params: [{ key: 'room', value: 'a', enabled: true }],
            description: 'The live feed.',
            auth: AUTH,
            autoConnect: true,
            websocket: { subprotocols: ['chat.v1'], verifyCertificate: false },
            socketio: { namespace: '/chat', version: 'v4' },
            graphql: { ackTimeoutMs: 500 },
            sse: { maximumMessageSizeKiB: 64, verifyCertificate: false },
            mqtt: {
                version: '3.1.1',
                will: { topic: 'gone', payload: 'bye', qos: 1, retain: true },
            },
            stomp: {
                version: '1.1',
                host: 'main',
                connectHeaders: [{ key: 'client-id', value: 'a', enabled: true }],
                heartbeatOutMs: 0,
                verifyCertificate: false,
            },
            grpc: { definition: 'echo', authority: 'echo.test', deadlineMs: 500 },
            subscriptions: [
                { destination: 'room/#', enabled: false, color: 'violet', mqtt: { qos: 2 } },
                {
                    destination: '/queue/a',
                    enabled: true,
                    stomp: { ack: 'client', headers: [{ key: 'x', value: '1', enabled: true }] },
                },
            ],
            retry: { attempts: 3, initialWaitMs: 100, maximumWaitMs: 1000, spread: 0 },
            keepalive: { enabled: false },
            handshake: { timeoutMs: 1000, encodeUrl: false },
            scripts: { onConnect: { source: 'console.log(1);', enabled: false } },
        };
        const { id } = await session.json(
            'create_connection',
            { workspace: 'Chat', environment: 'Laptop', ...sent },
            HASHED,
        );
        const read = await readConnection(fixture.realtimeRoot, 'chat', id.replace('chat/', ''));
        const skipped = ['id', 'origin', 'environmentId'];

        expect(read).toMatchObject({ ...sent, environmentId });
        expect(
            Object.keys(connectionFieldsSchema.shape).filter(
                (key) => !skipped.includes(key) && !(key in sent),
            ),
        ).toEqual([]);
    });

    it('keeps every field of an environment and of its variables', async () => {
        const made = await environment();
        const sent = { name: 'Server' };

        await session.json(
            'update_environment',
            { workspace: 'Chat', environment: made.id, expectedHash: made.hash, ...sent },
            HASHED,
        );

        const read = await readEnvironment(fixture.realtimeRoot, 'chat', made.id);
        const written = { ...sent, variables: [VARIABLE] };

        expect(read).toMatchObject(written);
        expect(
            Object.keys(environmentSchema.shape).filter(
                (key) => !['id', 'origin'].includes(key) && !(key in written),
            ),
        ).toEqual([]);
        expect(Object.keys(VARIABLE)).toEqual(Object.keys(variableSchema.shape));
    });

    it('keeps every field of the globals', async () => {
        const where = { origin: 'Local', app: 'request' };
        const { hash } = await session.json('get_globals', where, z.object({ hash: z.string() }));

        await session.json(
            'update_globals',
            { ...where, expectedHash: hash, set: [VARIABLE] },
            z.object({ hash: z.string() }),
        );

        expect(await readGlobals(fixture.root)).toEqual({ variables: [VARIABLE] });
        expect(Object.keys(globalsSchema.shape)).toEqual(['variables']);
    });
});
