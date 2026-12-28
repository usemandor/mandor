import { mkdtemp, rm, stat, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { answerDocument } from '@mandor/host/document-worker';
import type { ImportPlan } from '@mandor/interop-core';
import {
    applyImportPlan,
    buildImportPlan,
    connectionFile,
    createWorkspace,
    listConnections,
    PICK_LIMITS,
    updateConnection,
    writeRepoTree,
} from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ASYNC_FORMATS } from '../../../src/main/formats.js';

/** A document with two servers: each one becomes a connection of the workspace. */
const DOCUMENT = `
asyncapi: 3.0.0
info:
  title: Chat
  version: 1.0.0
servers:
  production:
    host: chat.example.com
    protocol: wss
  staging:
    host: staging.chat.example.com
    protocol: wss
channels:
  rooms:
    address: chat/rooms
    messages:
      hello:
        payload:
          type: object
`;

const LONG_AGO = new Date('2001-01-01T00:00:00Z');

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-async-import-again-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'chat', name: 'Chat', kind: 'async' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

/** The plan of the document as an import builds it: the whole workspace, as the app keeps it. */
async function planOf(document: string): Promise<ImportPlan> {
    const reply = await answerDocument(ASYNC_FORMATS, {
        source: { name: 'chat.yaml', text: document },
        scope: 'workspace',
        limits: PICK_LIMITS,
    });

    if (reply.kind !== 'read') {
        throw new Error('the document should be read');
    }

    const built = await buildImportPlan(root, reply.read, {
        stores: ['message', 'connection'],
        folderSettings: ['description', 'variables'],
        scope: 'workspace',
        workspaceId: 'chat',
        held: new Map(),
    });

    return built.plan;
}

function connectionsOf(plan: ImportPlan) {
    return plan.entries.filter((entry) => entry.place === 'connection');
}

async function datedLongAgo(): Promise<void> {
    const { connections } = await listConnections(root, 'chat');

    await Promise.all(
        connections.map((held) => {
            const file = connectionFile(root, 'chat', held.id);

            return utimes(file, LONG_AGO, LONG_AGO);
        }),
    );
}

async function wasWritten(id: string): Promise<boolean> {
    const { mtimeMs } = await stat(connectionFile(root, 'chat', id));

    return mtimeMs !== LONG_AGO.getTime();
}

describe('importing an AsyncAPI document again into a workspace of Mandor Realtime', () => {
    it('plans each connection it wrote before as an update that changes nothing', async () => {
        await applyImportPlan(root, 'chat', await planOf(DOCUMENT));

        const again = connectionsOf(await planOf(DOCUMENT));

        expect(again).toHaveLength(2);
        expect(again.map(({ class: kind, selected }) => [kind, selected])).toEqual([
            ['update', true],
            ['update', true],
        ]);
        expect(again.every((entry) => entry.class === 'update' && entry.unchanged === true)).toBe(
            true,
        );
    });

    it('leaves the files of the connections as they are when it applies', async () => {
        await applyImportPlan(root, 'chat', await planOf(DOCUMENT));
        await datedLongAgo();

        const applied = await applyImportPlan(root, 'chat', await planOf(DOCUMENT));
        const { connections } = await listConnections(root, 'chat');

        expect(connections).toHaveLength(2);
        expect(
            applied
                .filter(({ place }) => place === 'connection')
                .map(({ ok, reason }) => [ok, reason]),
        ).toEqual([
            [false, 'unchanged'],
            [false, 'unchanged'],
        ]);

        for (const held of connections) {
            expect(await wasWritten(held.id)).toBe(false);
        }
    });

    it('keeps out of the plan the server a person edited since, and plans the other as unchanged', async () => {
        await applyImportPlan(root, 'chat', await planOf(DOCUMENT));

        const { connections } = await listConnections(root, 'chat');
        const edited = connections.find(({ name }) => name === 'staging');

        if (edited === undefined) {
            throw new Error('the staging server should have been written');
        }

        await updateConnection(root, 'chat', edited.id, { url: 'wss://mine.example/v1' });

        const again = connectionsOf(await planOf(DOCUMENT));

        expect(
            again.map((entry) => [
                entry.name,
                entry.selected,
                entry.class === 'update' && entry.unchanged === true,
            ]),
        ).toEqual([
            ['production', true, true],
            ['staging', false, false],
        ]);
    });
});
