import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';

import { itemFile } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, WORKSPACE } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { lastCommit, type McpSession, startMcpSession } from '../support/mcp-session.js';

const HASHED = z.object({ id: z.string(), hash: z.string() });

let fixture: CliFixture;
let session: McpSession;

const committed = committedFixtures('both', seedOrders);

beforeEach(async () => {
    fixture = await committed();
    session = await startMcpSession(fixture.appData);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

function git(root: string, ...args: string[]): string {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
}

/** The id and the hash of an item, as the agent read it. */
async function read(id: string): Promise<{ id: string; expectedHash: string }> {
    const { hash } = await session.json('get_item', { id }, HASHED.pick({ hash: true }));

    return { id, expectedHash: hash };
}

async function listed(): Promise<string> {
    return (await session.call('list_items', { workspace: 'Payments' })).text;
}

describe('deleting what an agent read', () => {
    /** An agent that made ten requests and was told five were wrong takes those five away. */
    it('deletes every item it is handed, each in a commit of its own', async () => {
        const items = [await read('payments/orders/create'), await read('payments/orders/list')];
        const answer = await session.json(
            'delete_items',
            { items },
            z.object({ deleted: z.array(z.record(z.string(), z.unknown())) }),
        );

        expect(answer.deleted).toEqual([
            { id: 'payments/orders/create', name: 'Create', committed: true },
            { id: 'payments/orders/list', name: 'List', committed: true },
        ]);
        expect(git(fixture.root, 'log', '-2', '--format=%s')).toBe(
            'delete item List\ndelete item Create',
        );
        expect(git(fixture.root, 'status', '--porcelain')).toBe('');
        expect(await listed()).not.toContain('payments/orders/create');
        expect(await listed()).not.toContain('payments/orders/list');
    });

    /** What a person changed since the agent read it is theirs: the whole call is refused. */
    it('deletes nothing when one of them changed since it was read', async () => {
        const items = [await read('payments/orders/create'), await read('payments/orders/list')];
        const file = itemFile(fixture.root, WORKSPACE, 'orders/list');
        const commits = git(fixture.root, 'rev-list', '--count', 'HEAD');

        await writeFile(file, (await readFile(file, 'utf8')).replace('step=list', 'step=kept'));

        expect(await session.refusal('delete_items', { items })).toContain(
            'Nothing was deleted: payments/orders/list changed since',
        );
        expect(await listed()).toContain('payments/orders/create');
        expect(git(fixture.root, 'rev-list', '--count', 'HEAD')).toBe(commits);
    });

    /** Deleted once and then refused as gone, it would leave half a call done: neither goes. */
    it('refuses an item handed twice, and deletes nothing', async () => {
        const create = await read('payments/orders/create');

        expect(await session.refusal('delete_items', { items: [create, create] })).toContain(
            'payments/orders/create is handed twice',
        );
        expect(await listed()).toContain('payments/orders/create');
    });

    it('tells an item already gone as one it cannot take', async () => {
        const create = await read('payments/orders/create');

        await session.call('delete_items', { items: [create] });

        expect(await session.refusal('delete_items', { items: [create] })).toContain('or is gone');
    });

    it('refuses a folder, which goes with delete_folder once it is empty', async () => {
        const answer = await session.call('delete_items', {
            items: [{ id: 'payments/orders', expectedHash: 'whatever' }],
        });

        expect(answer.isError).toBe(true);
        expect(answer.text).toContain('is a folder');
        expect(await listed()).toContain('payments/orders/create');
    });

    it('deletes a connection of Realtime with the hash list_connections gave', async () => {
        const made = await session.json(
            'create_connection',
            { workspace: 'Chat', name: 'Live', url: 'wss://chat.test' },
            HASHED,
        );

        expect(
            (
                await session.call('delete_items', {
                    connections: [{ id: made.id, expectedHash: made.hash }],
                })
            ).isError,
        ).toBe(false);
        expect((await session.call('list_connections', { workspace: 'Chat' })).text).toBe(
            '{"connections":[]}',
        );
        expect(lastCommit(fixture.realtimeRoot)).toBe('delete connection Live');
    });

    it('refuses a request handed as a connection', async () => {
        const create = await read('payments/orders/create');

        expect(await session.refusal('delete_items', { connections: [create] })).toContain(
            'holds requests',
        );
    });
});
