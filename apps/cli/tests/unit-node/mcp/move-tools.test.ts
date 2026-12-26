import { readdir, readFile } from 'node:fs/promises';

import { initRepo } from '@mandor/git';
import { collectionDir, readCollectionTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { lastCommit, type McpSession, startMcpSession } from '../support/mcp-session.js';

const MOVED = z.object({ id: z.string() });

let fixture: CliFixture;
let session: McpSession;

beforeEach(async () => {
    fixture = await startCliFixture();
    session = await startMcpSession(fixture.appData);
    await seedOrders(fixture);
    await fixture.file('billing/collection.yaml', 'name: Billing\n');
    await fixture.file('orders/drafts/folder.yaml', 'name: Drafts\n');
    await initRepo(fixture.root);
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
