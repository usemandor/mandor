import { mkdtemp, rm, stat, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    connectionClaimFingerprint,
    type ImportPlan,
    type ImportResource,
    websocketConnectionOf,
} from '@mandor/interop-core';
import type { Connection } from '@mandor/schema';

import {
    applyImportPlan,
    buildImportPlan,
    connectionFile,
    createWorkspace,
    listConnections,
    updateConnection,
    writeRepoTree,
} from '../../src/index.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-connection-unchanged-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'pasarela', name: 'Pasarela', kind: 'async' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

const ASK = {
    stores: ['message', 'connection'],
    folderSettings: ['description', 'variables'],
    scope: 'workspace',
    workspaceId: 'pasarela',
    held: new Map(),
} as const;

const AS_OF_AN_ASYNCAPI = { kind: 'asyncapi', sourceId: 'pasarela@1' } as const;
const AS_OF_A_WORKSPACE = { kind: 'mandor', sourceId: 'pasarela-file' } as const;

function connection(
    origin: ImportResource['origin'],
    fields: Record<string, unknown>,
): ImportResource {
    return {
        place: 'connection',
        itemKind: null,
        route: 'produccion',
        name: 'produccion',
        fields,
        origin: { ...origin, fingerprint: connectionClaimFingerprint('produccion', fields) },
        degradations: [],
    };
}

/** A server of an AsyncAPI document: its name, address and transport, and what rides along unread. */
function server(url = 'wss://pasarela.example/v1'): ImportResource {
    return connection(AS_OF_AN_ASYNCAPI, {
        name: 'produccion',
        url,
        transport: 'websocket',
        bindings: { ws: { query: { token: '{{token}}' } } },
    });
}

/** A connection of a workspace file of Mandor: everything the connection has, its claim aside. */
function carried(change: Record<string, unknown> = {}): ImportResource {
    return connection(AS_OF_A_WORKSPACE, {
        name: 'produccion',
        url: 'https://pasarela.example/v1',
        transport: 'socketio',
        headers: [{ key: 'X-Token', value: '{{token}}', enabled: true }],
        params: [{ key: 'sala', value: '1', enabled: true }],
        description: 'Canal de pedidos.',
        auth: { type: 'bearer', token: '{{token}}' },
        socketio: { namespace: '/pedidos' },
        retry: { attempts: 3 },
        autoConnect: true,
        scripts: { onConnect: { source: 'log(1)' } },
        environmentId: null,
        ...change,
    });
}

/**
 * A WebSocket request of a Bruno or Insomnia collection, as its mapper makes it: with its query,
 * notes, auth and subprotocols.
 */
function request(): ImportResource {
    return websocketConnectionOf(
        {
            name: 'produccion',
            url: 'wss://pasarela.example/v1',
            description: 'Canal de pedidos.',
            headers: [
                { key: 'X-Token', value: '{{token}}', enabled: true },
                { key: 'Sec-WebSocket-Protocol', value: 'v1.pedidos', enabled: true },
            ],
            query: [{ key: 'sala', value: '1', enabled: true }],
            auth: { type: 'bearer', token: '{{token}}' },
            degradations: [],
        },
        { kind: 'insomnia', sourceId: 'wrk_1', route: 'produccion' },
    );
}

async function planOf(resource: ImportResource): Promise<ImportPlan> {
    return (await buildImportPlan(root, { name: 'Pasarela', resources: [resource] }, ASK)).plan;
}

async function importOf(resource: ImportResource): Promise<void> {
    await applyImportPlan(root, 'pasarela', await planOf(resource));
}

const LONG_AGO = new Date('2001-01-01T00:00:00Z');

/** Dates the file of the connection long ago, as the answer of whether an apply wrote it again. */
async function datedLongAgo(): Promise<void> {
    const file = connectionFile(root, 'pasarela', 'produccion');

    await utimes(file, LONG_AGO, LONG_AGO);
}

async function wasWritten(): Promise<boolean> {
    const { mtimeMs } = await stat(connectionFile(root, 'pasarela', 'produccion'));

    return mtimeMs !== LONG_AGO.getTime();
}

async function connectionHeld() {
    const { connections } = await listConnections(root, 'pasarela');

    return connections[0];
}

describe.each([
    ['a server of an AsyncAPI document', server],
    ['a connection of a workspace file of Mandor', carried],
    ['a WebSocket request of a Bruno or Insomnia collection', request],
] as const)('importing %s again that the workspace already holds', (_document, resource) => {
    it('plans it as an update that changes nothing', async () => {
        await importOf(resource());

        const [entry] = (await planOf(resource())).entries;

        expect(entry).toMatchObject({
            class: 'update',
            place: 'connection',
            selected: true,
            unchanged: true,
        });
    });

    it('writes nothing of it again, and says it was left as it was', async () => {
        await importOf(resource());

        const again = await planOf(resource());

        await datedLongAgo();

        const applied = await applyImportPlan(root, 'pasarela', again);

        expect(applied).toMatchObject([{ place: 'connection', ok: false, reason: 'unchanged' }]);
        expect(await wasWritten()).toBe(false);
    });
});

describe('importing a connection again after the document or a person changed it', () => {
    it('writes what the document changed, whatever part of the connection it is', async () => {
        await importOf(carried());

        const now = carried({ description: 'Otro canal.', retry: { attempts: 9 } });
        const [entry] = (await planOf(now)).entries;

        await datedLongAgo();
        await importOf(now);

        expect(entry).toMatchObject({ class: 'update', selected: true });
        expect(entry).not.toHaveProperty('unchanged');
        expect(await wasWritten()).toBe(true);
        expect(await connectionHeld()).toMatchObject({
            description: 'Otro canal.',
            retry: { attempts: 9 },
        });
    });

    it('writes the new address of a server the document moved', async () => {
        await importOf(server());

        const [entry] = (await planOf(server('wss://pasarela.example/v2'))).entries;

        expect(entry).toMatchObject({ class: 'update', selected: true });
        expect(entry).not.toHaveProperty('unchanged');
    });

    it('leaves a connection whose address a person edited as an update to read, not as no change', async () => {
        await importOf(server());
        await updateConnection(root, 'pasarela', 'produccion', { url: 'wss://mine.example' });

        const [entry] = (await planOf(server())).entries;

        expect(entry).toMatchObject({ class: 'update', selected: false });
        expect(entry).not.toHaveProperty('unchanged');
    });

    it.each<[string, Partial<Connection>]>([
        ['headers', { headers: [{ key: 'X-Token', value: 'mio', enabled: true }] }],
        ['query', { params: [{ key: 'sala', value: '2', enabled: true }] }],
        ['notes', { description: 'Mis notas.' }],
        ['auth', { auth: { type: 'bearer', token: 'mio' } }],
        ['settings', { socketio: { namespace: '/mio' } }],
        ['scripts', { scripts: { onConnect: { source: 'log(2)' } } }],
    ])('leaves the %s as a person changed them, for them to decide', async (_part, edit) => {
        await importOf(carried());
        await updateConnection(root, 'pasarela', 'produccion', edit);

        const plan = await planOf(carried({ url: 'https://pasarela.example/v2' }));

        await applyImportPlan(root, 'pasarela', plan);

        expect(plan.entries[0]).toMatchObject({ class: 'update', selected: false });
        expect(plan.entries[0]).not.toHaveProperty('unchanged');
        expect(await connectionHeld()).toMatchObject({
            url: 'https://pasarela.example/v1',
            ...edit,
        });
    });

    // An update is a patch: the part a document does not say stays as the person left it.
    it.each<[string, Partial<Connection>]>([
        ['headers', { headers: [{ key: 'X-Mine', value: '1', enabled: true }] }],
        ['query', { params: [{ key: 'a', value: '1', enabled: true }] }],
        ['notes', { description: 'Mis notas.' }],
        ['auth', { auth: { type: 'bearer', token: 'mio' } }],
        ['environment', { environmentId: 'dev' }],
    ])('updates the rest around the %s the document does not say', async (_part, edit) => {
        await importOf(server());
        await updateConnection(root, 'pasarela', 'produccion', edit);

        const [same] = (await planOf(server())).entries;

        await importOf(server('wss://pasarela.example/v2'));

        expect(same).toMatchObject({ class: 'update', selected: true, unchanged: true });
        expect(await connectionHeld()).toMatchObject({ url: 'wss://pasarela.example/v2', ...edit });
    });
});
