import { readFile, writeFile } from 'node:fs/promises';

import type { FolderSettings } from '@mandor/schema';
import { orderFile, readFolderSettings } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { UPDATE_FOLDER_INPUT } from '../../../src/mcp/folder-inputs.js';
import { type CliFixture, seedOrders, WORKSPACE } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { lastCommit, type McpSession, startMcpSession } from '../support/mcp-session.js';

const ID = 'payments/orders';
const HASHED = z.object({ id: z.string(), hash: z.string() });
const READ = HASHED.extend({ folder: z.record(z.string(), z.unknown()) });

const EVERYTHING = {
    name: 'Orders API',
    description: '# Orders\n\nEverything about an order.',
    variables: [{ name: 'version', value: 'v2', enabled: true, secret: false }],
    auth: { type: 'bearer', token: '{{token}}' },
    headers: [{ key: 'X-Trace', value: '1', enabled: true }],
    scripts: { onResponse: { source: 'mandor.test("ok", () => {})' } },
};

let fixture: CliFixture;
let session: McpSession;

const committed = committedFixtures('request', seedOrders);

beforeEach(async () => {
    fixture = await committed();
    session = await startMcpSession(fixture.appData);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

/** The settings the app reads from the file of the collection. */
function onDisk(root: string = fixture.root, id: string = ID): Promise<FolderSettings> {
    const [workspaceId = '', ...path] = id.split('/');

    return readFolderSettings(root, workspaceId, path.join('/'));
}

async function update(
    args: Record<string, unknown>,
    id: string = ID,
): Promise<z.infer<typeof HASHED>> {
    const { hash } = await session.json('get_folder', { id }, READ);

    return session.json('update_folder', { id, expectedHash: hash, ...args }, HASHED);
}

describe('the settings of a collection an agent writes', () => {
    it('writes every setting a collection holds, and keeps its order', async () => {
        const written = await update(EVERYTHING);

        expect(await onDisk()).toEqual({ ...EVERYTHING, order: ['create', 'list'] });
        expect(written.hash).toBe((await session.json('get_folder', { id: ID }, READ)).hash);
        expect((await session.json('get_folder', { id: ID }, READ)).folder).toEqual(EVERYTHING);
        expect(lastCommit(fixture.root)).toBe('update folder Orders API');
    });

    it('takes away what is null or empty and keeps what is not sent', async () => {
        await update(EVERYTHING);
        await update({
            description: null,
            auth: null,
            headers: [],
            variables: null,
            scripts: null,
        });

        expect(await onDisk()).toEqual({ name: 'Orders API', order: ['create', 'list'] });
    });

    it('commits a change of name alone as a rename', async () => {
        await update({ name: 'Renamed' });

        expect((await onDisk()).name).toBe('Renamed');
        expect(lastCommit(fixture.root)).toBe('rename folder Renamed');
    });

    it('refuses a secret variable before the file is touched', async () => {
        const file = orderFile(fixture.root, WORKSPACE, 'orders');
        const before = await readFile(file, 'utf8');
        const { hash } = await session.json('get_folder', { id: ID }, READ);
        const answer = await session.refusal('update_folder', {
            id: ID,
            expectedHash: hash,
            variables: [{ name: 'key', value: 'hunter2', secret: true }],
        });

        expect(answer).toContain('lives only in an environment');
        expect(await readFile(file, 'utf8')).toBe(before);
    });

    it('writes nothing over a file saved since it was read', async () => {
        const file = orderFile(fixture.root, WORKSPACE, 'orders');
        const { hash } = await session.json('get_folder', { id: ID }, READ);

        await writeFile(file, 'name: Saved by the app\n');

        expect(
            await session.refusal('update_folder', { id: ID, expectedHash: hash, name: 'Mine' }),
        ).toContain('changed since');
        expect(await readFile(file, 'utf8')).toBe('name: Saved by the app\n');
    });

    it('refuses to read or write an item as a folder', async () => {
        expect(await session.refusal('get_folder', { id: `${ID}/create` })).toContain(
            'no collection or folder',
        );
    });

    it('keeps description and variables in Realtime, and refuses what only a request sends', async () => {
        const { id } = await session.json(
            'create_collection',
            { workspace: 'Chat', name: 'Events' },
            z.object({ id: z.string() }),
        );

        await update({ description: 'What the server says.' }, id);

        expect((await onDisk(fixture.realtimeRoot, id)).description).toBe('What the server says.');

        const { hash } = await session.json('get_folder', { id }, READ);

        expect(
            await session.refusal('update_folder', { id, expectedHash: hash, headers: [] }),
        ).toContain('Mandor Realtime');
    });

    it('takes no key a collection does not have', () => {
        const input = { id: ID, expectedHash: 'h', order: [] };

        expect(UPDATE_FOLDER_INPUT.safeParse(input).success).toBe(false);
    });
});
