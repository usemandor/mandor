/** The hash of a collection or folder speaks of its own settings, not of what it holds. */
import { initRepo } from '@mandor/git';
import { readFolderSettings } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

const ID = `${WORKSPACE}/orders`;
const HASHED = z.looseObject({ id: z.string(), hash: z.string() });

let fixture: CliFixture;
let session: McpSession;
let other: McpSession;

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedOrders(fixture);
    session = await startMcpSession(fixture.appData);
    other = await startMcpSession(fixture.appData);
    await initRepo(fixture.root);
});

afterEach(async () => {
    await session.close();
    await other.close();
    await fixture.stop();
});

async function hashOf(): Promise<string> {
    return (await session.json('get_folder', { id: ID }, HASHED)).hash;
}

function childrenOnDisk(): Promise<readonly string[]> {
    return readFolderSettings(fixture.root, WORKSPACE, 'orders').then(({ order }) => order ?? []);
}

describe('writing a folder that gained children since it was read', () => {
    it('takes the hash read before them, and keeps them all', async () => {
        const hash = await hashOf();
        const made = await other.json('create_folder', { parent: ID, name: 'Refunds' }, HASHED);

        expect(await hashOf()).toBe(hash);

        await session.json('update_folder', { id: ID, expectedHash: hash, name: 'Mine' }, HASHED);

        expect(await childrenOnDisk()).toEqual(['create', 'list', made.id.split('/').at(-1)]);
    });

    it('loses none while another server makes them', async () => {
        const hash = await hashOf();
        const names = ['A', 'B', 'C'];

        await Promise.all([
            session.json('update_folder', { id: ID, expectedHash: hash, name: 'Mine' }, HASHED),
            ...names.map((name) => other.json('create_folder', { parent: ID, name }, HASHED)),
        ]);

        expect(await childrenOnDisk()).toHaveLength(2 + names.length);
    });

    it('still refuses a hash read before its own settings changed', async () => {
        const hash = await hashOf();

        await other.json('update_folder', { id: ID, expectedHash: hash, name: 'Theirs' }, HASHED);

        expect(
            await session.refusal('update_folder', { id: ID, expectedHash: hash, name: 'Mine' }),
        ).toContain('changed since');
    });
});
