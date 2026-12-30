import { execFile } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, WORKSPACE } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

const ROW = z.object({ id: z.string(), title: z.string() });

const LISTED = z.object({ changes: z.array(ROW) });

const FILE = z.object({ file: z.number(), mark: z.string(), name: z.string() });

const DETAIL = ROW.extend({ files: z.array(FILE) });

const TEXTS = z.object({ before: z.string().nullable(), after: z.string().nullable() });

const RESTORED = z.object({ status: z.string(), committed: z.boolean() });

const HERE = { app: 'request', origin: 'Local' };

const ITEM = 'payments/orders/list';

let fixture: CliFixture;
let session: McpSession;

async function changes(args: Record<string, unknown> = {}): Promise<z.infer<typeof ROW>[]> {
    const listed = await session.json('list_changes', { ...HERE, ...args }, LISTED);

    return listed.changes;
}

/** Deletes the item as an agent does, and answers the change that did it. */
async function deleteItem(): Promise<string> {
    const { hash } = await session.json('get_item', { id: ITEM }, z.object({ hash: z.string() }));

    await session.call('delete_items', { items: [{ id: ITEM, expectedHash: hash }] });

    const [last] = await changes();

    return last?.id ?? '';
}

function itemText(): Promise<string> {
    return readFile(
        join(fixture.root, 'workspaces', WORKSPACE, 'collections', 'orders', 'list.yaml'),
        'utf8',
    );
}

/** Saves as someone outside the app would, with nothing held back. */
async function committed(): Promise<void> {
    const git = promisify(execFile);

    await git('git', ['add', '-A'], { cwd: fixture.root });
    await git('git', ['commit', '-q', '-m', 'outside'], { cwd: fixture.root });
}

const copied = committedFixtures('request', seedOrders);

beforeEach(async () => {
    fixture = await copied();
    session = await startMcpSession(fixture.appData);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

describe('reading the history of an origin for an agent', () => {
    it('lists the changes newest first, titled by what they did', async () => {
        const id = await deleteItem();
        const [last] = await changes();

        expect(last).toEqual(expect.objectContaining({ id, title: 'Delete item List' }));
        expect(await changes({ show: 'deleted' })).toHaveLength(1);
        expect(await changes({ query: 'nothing like this' })).toEqual([]);
    });

    it('answers one change with its files, and the text of one before and after', async () => {
        const change = await deleteItem();
        const found = await session.json('get_change', { ...HERE, change }, DETAIL);
        const item = found.files.find((each) => each.name === 'List');
        const texts = await session.json(
            'get_change',
            { ...HERE, change, file: item?.file },
            TEXTS,
        );

        expect(item?.mark).toBe('deleted');
        expect(texts.before).toContain('name: List');
        expect(texts.after).toBeNull();
    });

    it('says so for a change the origin does not have', async () => {
        const told = await session.refusal('get_change', { ...HERE, change: 'abcdef1' });

        expect(told).toContain('list_changes');
    });

    it('serves no history to a server of folders only', async () => {
        const held = await startMcpSession(fixture.appData, { repos: [fixture.root] });
        const told = await held.refusal('list_changes', HERE);

        await held.close();

        expect(told).toContain('Only the folders');
        expect(told).not.toContain('server');
    });
});

describe('restoring a change for an agent', () => {
    it('brings back what the change deleted, as a new change on top', async () => {
        const change = await deleteItem();
        const restored = await session.json('restore_change', { ...HERE, change }, RESTORED);
        const [last] = await changes();

        expect(restored).toEqual({ status: 'done', committed: true });
        expect(await itemText()).toContain('name: List');
        expect(last?.title).toBe('Restore item List');
    });

    it('answers nothing the second time', async () => {
        const change = await deleteItem();

        await session.call('restore_change', { ...HERE, change });

        const again = await session.json(
            'restore_change',
            { ...HERE, change },
            z.object({ status: z.string() }),
        );

        expect(again.status).toBe('nothing');
    });

    it('names what could not come back without the value of a secret', async () => {
        const path = join(fixture.root, 'workspaces', WORKSPACE, 'environments', 'qa.yaml.bak');

        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, 'variables:\n  - secret: true\n value: s3cr3t\n', 'utf8');
        await committed();
        await rm(path);
        await committed();

        const [last] = await changes();
        const restored = await session.json(
            'restore_change',
            { ...HERE, change: last?.id },
            z.object({ status: z.string(), left: z.array(z.string()) }),
        );

        expect(restored).toEqual({ status: 'done', left: ['qa.yaml.bak'] });
    });

    it('refuses a file the change does not have', async () => {
        const change = await deleteItem();
        const told = await session.refusal('restore_change', { ...HERE, change, file: 40 });

        expect(told).toContain('Nothing was restored');
    });
});
