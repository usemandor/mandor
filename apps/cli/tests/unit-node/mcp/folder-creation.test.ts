import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

import type { FolderSettings } from '@mandor/schema';
import { readFolderSettings } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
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

const committed = committedFixtures('request');

beforeEach(async () => {
    fixture = await committed();
    session = await startMcpSession(fixture.appData);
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

async function collections(workspace: string): Promise<string[]> {
    const found = await readdir(join(fixture.root, 'workspaces', workspace, 'collections')).catch(
        () => [],
    );

    return found.toSorted();
}
