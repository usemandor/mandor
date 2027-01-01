import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createWorkspace, writeRepoTree, listConnections } from '../../src/index.js';
import { writeConnectionEntry } from '../../src/import/write-connection-entry.js';
import type { WritableEntry } from '../../src/import/writable-entry.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-write-connection-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'pasarela', name: 'Pasarela', kind: 'async' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

const origin = { kind: 'insomnia', sourceId: 'wrk:1' } as const;

function connectionEntry(
    entryClass: 'add' | 'update',
    fields: Record<string, unknown>,
): WritableEntry {
    return {
        class: entryClass,
        place: 'connection',
        route: 'pedidos-en-vivo',
        name: 'Pedidos en vivo',
        selected: true,
        resource: {
            place: 'connection',
            itemKind: null,
            route: 'pedidos-en-vivo',
            name: 'Pedidos en vivo',
            fields: { name: 'Pedidos en vivo', transport: 'websocket', ...fields },
            origin,
            degradations: [],
        },
    };
}

const FULL = {
    url: 'wss://api.test/pedidos',
    headers: [
        { key: 'X-Token', value: '{{token}}', enabled: true },
        { key: 'X-Off', value: '1', enabled: false },
    ],
    params: [{ key: 'sala', value: '1', enabled: true }],
    description: 'Canal de pedidos.',
    auth: { type: 'bearer', token: '{{token}}' },
    websocket: { subprotocols: ['json', 'v2'] },
};

describe('writeConnectionEntry', () => {
    it('is written with the headers, query, notes, auth and subprotocols the document carried', async () => {
        await writeConnectionEntry(root, 'pasarela', connectionEntry('add', FULL));
        const { connections } = await listConnections(root, 'pasarela');

        expect(connections).toHaveLength(1);
        expect(connections[0]).toMatchObject({ ...FULL, transport: 'websocket', origin });
    });

    it('is updated with what the document carries now, its headers included', async () => {
        await writeConnectionEntry(root, 'pasarela', connectionEntry('add', FULL));

        await writeConnectionEntry(
            root,
            'pasarela',
            connectionEntry('update', {
                url: 'wss://api.test/otros',
                headers: [{ key: 'X-Token', value: 'nuevo', enabled: true }],
                description: 'Otro canal.',
            }),
        );
        const { connections } = await listConnections(root, 'pasarela');

        expect(connections[0]).toMatchObject({
            url: 'wss://api.test/otros',
            headers: [{ key: 'X-Token', value: 'nuevo', enabled: true }],
            description: 'Otro canal.',
            params: [{ key: 'sala', value: '1', enabled: true }],
        });
    });

    it('is written without a part that is not valid and keeps the rest', async () => {
        const headers = [{ key: 'A', value: '1', enabled: true }];
        const fields = { url: 'wss://api.test/x', headers, description: 7 };

        await writeConnectionEntry(root, 'pasarela', connectionEntry('add', fields));
        const { connections } = await listConnections(root, 'pasarela');

        expect(connections[0]).toMatchObject({ headers });
        expect(connections[0]?.description).toBeUndefined();
    });

    /** What the document names wrong falls back to what the plan knows: its name, a websocket. */
    it('takes the name of the plan and the websocket when the document gives neither', async () => {
        const fields = { url: 'wss://api.test/x', name: 7, transport: 'carrier pigeon' };

        await writeConnectionEntry(root, 'pasarela', connectionEntry('add', fields));
        const { connections } = await listConnections(root, 'pasarela');

        expect(connections[0]).toMatchObject({ name: 'Pedidos en vivo', transport: 'websocket' });
    });

    it('keeps the url it had when the document carries none now', async () => {
        await writeConnectionEntry(root, 'pasarela', connectionEntry('add', FULL));
        await writeConnectionEntry(root, 'pasarela', connectionEntry('update', {}));
        const { connections } = await listConnections(root, 'pasarela');

        expect(connections[0]?.url).toBe(FULL.url);
    });

    /** The own format carries the whole connection: it comes back as it left, settings and all. */
    it('is written with its environment, settings and scripts, and as GraphQL when it is one', async () => {
        const settings = {
            url: 'wss://api.test/graphql',
            transport: 'graphql',
            environmentId: 'staging',
            autoConnect: true,
            handshake: { timeoutMs: 5000 },
            scripts: { onConnect: { source: 'mandor.log("hola")' } },
        };

        await writeConnectionEntry(root, 'pasarela', connectionEntry('add', settings));
        const { connections } = await listConnections(root, 'pasarela');

        expect(connections[0]).toMatchObject(settings);
    });
});
