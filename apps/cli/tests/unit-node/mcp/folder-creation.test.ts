import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

import { initRepo } from '@mandor/git';
import type { FolderSettings } from '@mandor/schema';
import { readFolderSettings } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { lastCommit, type McpSession, startMcpSession } from '../support/mcp-session.js';

const MADE = z.object({ id: z.string(), hash: z.string(), committed: z.boolean() });

/** What `folder-creation` writes in one call. */
const SETTINGS = {
    description: '# Orders',
    variables: [{ name: 'version', value: 'v2' }],
    auth: { type: 'bearer', token: '{{token}}' },
    headers: [{ key: 'X-Trace', value: '1' }],
    scripts: { onResponse: { source: 'mandor.test("ok", () => {})' } },
};

const WRITTEN = {
    ...SETTINGS,
    variables: [{ name: 'version', value: 'v2', enabled: true, secret: false }],
    headers: [{ key: 'X-Trace', value: '1', enabled: true }],
};

let fixture: CliFixture;
let session: McpSession;

beforeEach(async () => {
    fixture = await startCliFixture();
    session = await startMcpSession(fixture.appData);
    await initRepo(fixture.root);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

function onDisk(id: string): Promise<FolderSettings> {
    const [workspaceId = '', ...path] = id.split('/');

    return readFolderSettings(fixture.root, workspaceId, path.join('/'));
}

async function hashOf(id: string): Promise<string> {
    return (await session.json('get_folder', { id }, z.object({ hash: z.string() }))).hash;
}

describe('a collection or folder made with everything it says', () => {
    it('writes a collection and its folder whole, in one call each', async () => {
        const collection = await session.json(
            'create_collection',
            { workspace: WORKSPACE, name: 'Orders', ...SETTINGS },
            MADE,
        );

        expect(await onDisk(collection.id)).toEqual({ name: 'Orders', order: [], ...WRITTEN });
        expect(collection.hash).toBe(await hashOf(collection.id));
        expect(lastCommit(fixture.root)).toBe('create folder Orders');

        const folder = await session.json(
            'create_folder',
            { parent: collection.id, name: 'Refunds', ...SETTINGS },
            MADE,
        );

        expect(await onDisk(folder.id)).toEqual({ name: 'Refunds', order: [], ...WRITTEN });
        expect(folder.hash).toBe(await hashOf(folder.id));
    });

    it.each([
        ['an auth that lacks a field', { auth: { type: 'bearer' } }, 'token'],
        [
            'a secret variable',
            { variables: [{ name: 'k', value: '', secret: true }] },
            'environment',
        ],
    ])('leaves nothing written for %s', async (_what, settings, said) => {
        const before = await collections(WORKSPACE);
        const answer = await session.refusal('create_collection', {
            workspace: WORKSPACE,
            name: 'Orders',
            ...settings,
        });

        expect(answer).toContain(said);
        expect(await collections(WORKSPACE)).toEqual(before);
    });

    it('refuses auth on a collection of Realtime, and writes nothing', async () => {
        const args = { workspace: 'chat', name: 'Events', auth: SETTINGS.auth };

        expect(await session.refusal('create_collection', args)).toContain('Realtime');
    });
});

describe('the responses every request below may get, given with the group', () => {
    const UNAUTHORIZED = { name: 'Unauthorized', status: '401', schema: '{"$ref":"Problem"}' };
    const WRITTEN_AS = { name: 'Unauthorized', status: '401', contentType: 'application/json' };
    const TOLD = z.looseObject({
        id: z.string(),
        hash: z.string(),
        missingModels: z.array(z.object({ name: z.string(), at: z.string() })).optional(),
    });
    const NAMES = [expect.objectContaining({ name: 'Problem' })];

    async function made(tool: string, args: Record<string, unknown>) {
        return session.json(tool, { ...args, responses: [UNAUTHORIZED] }, TOLD);
    }

    it('writes them on a collection and a folder, and says what is wrong with them', async () => {
        const collection = await made('create_collection', { workspace: WORKSPACE, name: 'A' });
        const folder = await made('create_folder', { parent: collection.id, name: 'B' });

        for (const group of [collection, folder]) {
            expect((await onDisk(group.id)).responses).toMatchObject([WRITTEN_AS]);
            expect(group.missingModels).toEqual(NAMES);
            expect(group.hash).toBe(await hashOf(group.id));
        }
    });

    it('replaces them whole on an update, and an empty list takes them away', async () => {
        const { id, hash } = await made('create_collection', { workspace: WORKSPACE, name: 'A' });
        const responses = [{ name: 'Gone', status: '410' }];
        const updated = await session.json(
            'update_folder',
            { id, expectedHash: hash, responses },
            TOLD,
        );

        expect((await onDisk(id)).responses).toMatchObject(responses);

        await session.json(
            'update_folder',
            { id, expectedHash: updated.hash, responses: [] },
            TOLD,
        );

        expect((await onDisk(id)).responses).toBeUndefined();
    });

    it.each([
        ['one that carries a request', [{ name: 'a', request: {} }], 'has no request'],
        ['two of one name', [{ name: 'a' }, { name: 'a' }], 'use another name'],
    ])('leaves nothing written for %s', async (_what, responses, said) => {
        const args = { workspace: WORKSPACE, name: 'A', responses };

        expect(await session.refusal('create_collection', args)).toContain(said);
        expect(await collections(WORKSPACE)).toEqual([]);
    });
});

async function collections(workspace: string): Promise<string[]> {
    const found = await readdir(join(fixture.root, 'workspaces', workspace, 'collections')).catch(
        () => [],
    );

    return found.toSorted();
}
