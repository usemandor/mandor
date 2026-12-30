// move_node, one id or several: `move-tools.ts`, `move-many.ts` and `move-places.ts`.
import { execFileSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';

import { collectionDir, readCollectionTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, WORKSPACE } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { lastCommit, type McpSession, startMcpSession } from '../support/mcp-session.js';

const MOVED = z.object({ id: z.string() });

let fixture: CliFixture;
let session: McpSession;

const committed = committedFixtures('request', async (built) => {
    await seedOrders(built);
    await built.file('billing/collection.yaml', 'name: Billing\n');
    await built.file('orders/drafts/folder.yaml', 'name: Drafts\n');
});

beforeEach(async () => {
    fixture = await committed();
    session = await startMcpSession(fixture.appData);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

/** The paths of the tree as the lateral lists them, depth first. */
async function paths(): Promise<string[]> {
    const { nodes } = await readCollectionTree(fixture.root, WORKSPACE);
    const listed = (node: (typeof nodes)[number]): string[] =>
        node.kind === 'item' ? [node.path] : [node.path, ...node.children.flatMap(listed)];

    return nodes.flatMap(listed);
}

function move(id: string, parent: string, position?: number): Promise<z.infer<typeof MOVED>> {
    const args = {
        id: `${WORKSPACE}/${id}`,
        parent,
        ...(position === undefined ? {} : { position }),
    };

    return session.json('move_node', args, MOVED);
}

describe('the moves an agent makes', () => {
    it('takes an item to another folder, at the place asked', async () => {
        await move('orders/create', `${WORKSPACE}/orders/drafts`);

        const moved = await move('orders/list', `${WORKSPACE}/orders/drafts`, 0);

        expect(moved.id).toBe(`${WORKSPACE}/orders/drafts/list`);
        expect(await paths()).toEqual(
            expect.arrayContaining(['orders/drafts/list', 'orders/drafts/create']),
        );
        expect((await paths()).indexOf('orders/drafts/list')).toBeLessThan(
            (await paths()).indexOf('orders/drafts/create'),
        );
        expect(lastCommit(fixture.root)).toBe('move item List to Drafts');
    });

    it('reorders where it is', async () => {
        await move('orders/list', `${WORKSPACE}/orders`, 0);

        expect((await paths()).indexOf('orders/list')).toBeLessThan(
            (await paths()).indexOf('orders/create'),
        );
        expect(lastCommit(fixture.root)).toBe('reorder folder Orders');
    });

    it('makes a folder taken to the top a collection, its file renamed', async () => {
        await move('orders/drafts', WORKSPACE);

        expect(await readdir(collectionDir(fixture.root, WORKSPACE))).toContain('drafts');
        expect(
            await readFile(
                `${collectionDir(fixture.root, WORKSPACE)}/drafts/collection.yaml`,
                'utf8',
            ),
        ).toContain('Drafts');
    });

    it.each([
        ['an item to the top level', 'orders/create', WORKSPACE, 'top level'],
        ['a collection into a folder', 'billing', `${WORKSPACE}/orders`, 'stays at the top'],
        ['a folder into itself', 'orders/drafts', `${WORKSPACE}/orders/drafts`, 'inside itself'],
        ['something that is not there', 'orders/nope', `${WORKSPACE}/orders`, 'Nothing has'],
    ])('refuses %s', async (_what, id, parent, said) => {
        const before = await paths();
        const args = { id: `${WORKSPACE}/${id}`, parent };

        expect(await session.refusal('move_node', args)).toContain(said);
        expect(await paths()).toEqual(before);
    });
});

const MANY = z.object({
    into: z.string(),
    committed: z.boolean(),
    moved: z.array(z.object({ id: z.string() })),
});

function moveMany(ids: readonly string[], parent: string, position?: number) {
    const args = {
        id: ids.map((id) => `${WORKSPACE}/${id}`),
        parent: `${WORKSPACE}/${parent}`,
        ...(position === undefined ? {} : { position }),
    };

    return session.json('move_node', args, MANY);
}

/** The paths right under a folder, in the order the lateral lists them. */
async function under(folder: string): Promise<string[]> {
    const listed = await paths();

    return listed.filter((path) => path.slice(0, path.lastIndexOf('/')) === folder);
}

describe('several nodes moved in one call', () => {
    it('leaves them in the order written, with one commit', async () => {
        const answer = await moveMany(['orders/list', 'orders/drafts', 'orders/create'], 'orders');

        expect(answer.committed).toBe(true);
        expect(await under('orders')).toEqual(['orders/list', 'orders/drafts', 'orders/create']);
        expect(lastCommit(fixture.root)).toBe('reorder folder Orders');
        expect(execFileSync('git', ['status', '--porcelain'], { cwd: fixture.root })).toHaveLength(
            0,
        );
    });

    it('takes them together to another folder, in that order, at the place asked', async () => {
        await move('orders/drafts', `${WORKSPACE}/billing`);

        const answer = await moveMany(['orders/list', 'orders/create'], 'billing', 0);

        expect(answer.moved.map(({ id }) => id)).toEqual([
            `${WORKSPACE}/billing/list`,
            `${WORKSPACE}/billing/create`,
        ]);
        expect(await under('billing')).toEqual([
            'billing/list',
            'billing/create',
            'billing/drafts',
        ]);
        expect(lastCommit(fixture.root)).toBe('move item List, Create to Billing');
    });

    it.each([
        ['ids of two parents', ['orders/list', 'billing'], 'share one parent'],
        ['an id written twice', ['orders/list', 'orders/list'], 'twice'],
        ['one that is not there', ['orders/list', 'orders/nope'], 'Nothing has'],
    ])('refuses %s and moves nothing', async (_what, ids, said) => {
        const before = await paths();
        const args = {
            id: ids.map((id) => `${WORKSPACE}/${id}`),
            parent: `${WORKSPACE}/orders/drafts`,
        };

        expect(await session.refusal('move_node', args)).toContain(said);
        expect(await paths()).toEqual(before);
    });

    it('moves none when the folder already has one of the names', async () => {
        await fixture.request('orders/drafts/create', { name: 'Create', url: 'http://a.test/' });
        const before = await paths();
        const args = {
            id: [`${WORKSPACE}/orders/list`, `${WORKSPACE}/orders/create`],
            parent: `${WORKSPACE}/orders/drafts`,
        };

        expect(await session.refusal('move_node', args)).toContain('already');
        expect(await paths()).toEqual(before);
    });
});
