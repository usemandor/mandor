// The tools that ask the id of a collection, folder or request take the address `mandor run`
// takes too: `writtenNodePlace` of `mcp/node-place.ts`.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

const HELD = z.object({ id: z.string(), hash: z.string() });

const DELETED = z.object({ deleted: z.array(z.object({ id: z.string() })) });

let fixture: CliFixture;
let session: McpSession;

const committed = committedFixtures('request', seedOrders);

beforeEach(async () => {
    fixture = await committed();
    session = await startMcpSession(fixture.appData, {
        allow: { execute: true, scripts: false, secretsEnv: false },
    });
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

describe('a node named by its address', () => {
    it('is read, sent, run and written into, and answers its id', async () => {
        const held = await session.json('get_item', { id: 'Payments/Orders/List' }, HELD);
        const sent = await session.json(
            'send_request',
            { id: 'Payments/Orders/List' },
            z.object({ id: z.string() }),
        );
        const run = await session.json(
            'run_collection',
            { id: 'Payments/Orders' },
            z.object({ requests: z.array(z.object({ id: z.string() })) }),
        );
        const made = await session.json(
            'create_request',
            { parent: 'Payments/Orders', name: 'New' },
            HELD,
        );

        expect([held.id, sent.id]).toEqual(['payments/orders/list', 'payments/orders/list']);
        expect(run.requests).toHaveLength(2);
        expect(made.id).toMatch(/^payments\/orders\//u);
    });

    it('lists under it, moves it and deletes it', async () => {
        const listed = await session.call('list_items', { under: 'Payments/Orders' });
        const held = await session.json('get_item', { id: 'Payments/Orders/List' }, HELD);
        const gone = await session.json(
            'delete_items',
            { items: [{ id: 'Payments/Orders/List', expectedHash: held.hash }] },
            DELETED,
        );

        expect(listed.text).toContain('payments/orders/list');
        expect(gone.deleted.map(({ id }) => id)).toEqual(['payments/orders/list']);
    });

    it('takes the method before the name, as "mandor ls" writes it', async () => {
        await fixture.request('orders/again', {
            name: 'List',
            method: 'DELETE',
            url: '{{baseUrl}}/echo',
        });

        const held = await session.json('get_item', { id: 'Payments/Orders/DELETE List' }, HELD);

        expect(held.id).toBe('payments/orders/again');
    });

    it('tells what was written, whole, when nothing has that address', async () => {
        const told = await session.refusal('get_item', { id: 'Payments/Orders/Nope' });

        expect(told).toContain('"Payments/Orders/Nope"');
    });

    it('gives the id of each when two have that address', async () => {
        await fixture.request('orders/again', { name: 'List', url: '{{baseUrl}}/echo' });

        const told = await session.refusal('get_item', { id: 'Payments/Orders/List' });

        expect(told).toContain('"Payments/Orders/List" matches 2 places');
        expect(told).toContain('"Payments/Orders/GET List"  payments/orders/list');
        expect(told).toContain('payments/orders/again');
        expect(told).toContain('payments/orders/list');
    });
});
