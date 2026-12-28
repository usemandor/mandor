import { readFile, writeFile } from 'node:fs/promises';

import { contentHashOf, itemFile } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

let fixture: CliFixture;
let session: McpSession;

beforeEach(async () => {
    fixture = await startCliFixture();
    session = await startMcpSession(fixture.appData);
    await seedOrders(fixture);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

describe('reading the collections of a workspace', () => {
    it('lists the tree of one workspace with the ids the other tools take', async () => {
        const answer = await session.call('list_items', { workspace: 'Payments' });

        expect(JSON.parse(answer.text)).toEqual({
            origins: [
                {
                    origin: 'Local',
                    workspaces: [
                        expect.objectContaining({
                            id: WORKSPACE,
                            collections: [
                                expect.objectContaining({
                                    id: 'payments/orders',
                                    children: [
                                        expect.objectContaining({
                                            id: 'payments/orders/create',
                                            mark: 'POST',
                                        }),
                                        expect.objectContaining({
                                            id: 'payments/orders/list',
                                            mark: 'GET',
                                        }),
                                    ],
                                }),
                            ],
                        }),
                    ],
                },
            ],
        });
    });

    it('names the request file it could not read, with its workspace', async () => {
        await writeFile(itemFile(fixture.root, WORKSPACE, 'orders/broken'), 'name: [\n');

        const answer = await session.call('list_items', { workspace: 'Payments' });

        expect(JSON.parse(answer.text)).toMatchObject({
            unreadable: [
                {
                    origin: 'Local',
                    workspace: WORKSPACE,
                    file: expect.stringMatching(/\/broken\.yaml$/u) as unknown,
                },
            ],
        });
    });

    it('lists every workspace when it is handed none', async () => {
        const answer = await session.call('list_items');

        expect(answer.text).toContain('"id":"payments"');
        expect(answer.text).toContain('"id":"chat"');
    });

    it('lists only what is under the id it is handed', async () => {
        const answer = await session.call('list_items', { under: 'payments/orders/list' });

        expect(answer.text).toContain('payments/orders/list');
        expect(answer.text).not.toContain('payments/orders/create');
    });

    it('refuses an id under which nothing is', async () => {
        const answer = await session.call('list_items', { under: 'payments/nothing' });

        expect(answer.isError).toBe(true);
        expect(answer.text).toContain('Nothing has the id');
    });

    it('refuses an under that names no workspace, telling the shape of an id', async () => {
        const answer = await session.call('list_items', { under: '/orders' });

        expect(answer.isError).toBe(true);
        expect(answer.text).toContain('<workspace id>/<path>');
        expect(answer.text).not.toContain('mandor');
    });

    /** The hash is of the text the item was read from: the same read, not a second one. */
    it('reads one item whole with the hash of its file', async () => {
        const text = await readFile(itemFile(fixture.root, WORKSPACE, 'orders/create'), 'utf8');
        const answer = await session.call('get_item', { id: 'payments/orders/create' });

        expect(JSON.parse(answer.text)).toEqual({
            id: 'payments/orders/create',
            hash: contentHashOf(text),
            item: expect.objectContaining({
                kind: 'request',
                name: 'Create',
                method: 'POST',
                url: '{{baseUrl}}/echo?step=create',
            }) as unknown,
        });
    });

    it('points a folder to list_items, and tells an item that is not there', async () => {
        expect(await session.refusal('get_item', { id: 'payments/orders' })).toContain(
            'is a folder',
        );
        expect(await session.refusal('get_item', { id: 'payments/orders/gone' })).toContain(
            'No item has the id',
        );
    });

    it('refuses an id that climbs out of its workspace', async () => {
        const answer = await session.call('get_item', { id: 'payments/../../etc' });

        expect(answer.isError).toBe(true);
    });
});

describe('reading a request as curl', () => {
    const CURL = z.object({
        id: z.string(),
        hash: z.string(),
        curl: z.string(),
        leftOut: z.array(z.string()).optional(),
    });

    it('writes it with its variables resolved and every secret left as its name', async () => {
        await fixture.request('orders/signed', {
            url: '{{baseUrl}}/signed',
            headers: [{ key: 'X-Token', value: '{{token}}', enabled: true }],
        });

        const id = 'payments/orders/signed';
        const read = await session.json('get_item', { id, as: 'curl' }, CURL);

        expect(read.curl).toContain(`${fixture.origin}/signed`);
        expect(read.curl).toContain('X-Token: {{token}}');
        expect(read.leftOut).toBeUndefined();
        expect(fixture.received).toEqual([]);
    });

    it('says which body waits for a file', async () => {
        await fixture.request('orders/upload', {
            url: '{{baseUrl}}/upload',
            body: { type: 'binary', file: '' },
        });

        const args = { id: 'payments/orders/upload', as: 'curl' };
        const read = await session.json('get_item', args, CURL);

        expect(read.leftOut).toEqual(['The body waits for a file: the command names none.']);
    });

    it.each([
        [{ id: 'payments/orders/create', as: 'curl', fields: ['url'] }, 'pass one'],
        [{ id: 'payments/orders/create', environment: 'Local' }, 'goes with "as"'],
        [{ id: 'payments/orders/create', as: 'curl', environment: 'Prod' }, 'No environment'],
    ])('refuses %j', async (args, reason) => {
        expect(await session.refusal('get_item', args)).toContain(reason);
    });
});
