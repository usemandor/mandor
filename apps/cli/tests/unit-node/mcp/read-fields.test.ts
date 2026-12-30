// `fields` of `get_item` and `get_folder`, from `picked-fields.ts` and `item-field-names.ts`:
// only what was asked for.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

const ITEM = z.object({
    id: z.string(),
    hash: z.string(),
    item: z.record(z.string(), z.unknown()),
});

const FOLDER = z.object({
    id: z.string(),
    hash: z.string(),
    folder: z.record(z.string(), z.unknown()),
});

const LIST = 'payments/orders/list';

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

describe('reading only some fields of an item', () => {
    it('answers them with the id, the name and the hash, and nothing else', async () => {
        const whole = await session.json('get_item', { id: LIST }, ITEM);
        const some = await session.json('get_item', { id: LIST, fields: ['url'] }, ITEM);

        expect(some).toEqual({
            id: LIST,
            hash: whole.hash,
            item: { name: 'List', url: '{{baseUrl}}/echo?step=list' },
        });
    });

    it('takes a field the item has nothing in, and answers without it', async () => {
        const some = await session.json('get_item', { id: LIST, fields: ['bodySchema'] }, ITEM);

        expect(some.item).toEqual({ name: 'List' });
    });

    it('refuses a name that is no field, naming those there are', async () => {
        const refused = await session.refusal('get_item', { id: LIST, fields: ['body', 'nope'] });

        expect(refused).toContain('no field "nope"');
        expect(refused).toContain('bodySchema');
        expect(refused).toContain('examples');
    });
});

describe('reading only some fields of a folder', () => {
    it('answers them with the id, the name and the hash, and nothing else', async () => {
        const id = 'payments/orders';
        const some = await session.json('get_folder', { id, fields: ['name'] }, FOLDER);

        expect(some.folder).toEqual({ name: 'Orders' });
        expect(some.hash).not.toBe('');
    });

    it('refuses a name that is no field, naming those there are', async () => {
        const refused = await session.refusal('get_folder', {
            id: 'payments/orders',
            fields: ['url'],
        });

        expect(refused).toContain('no field "url"');
        expect(refused).toContain('description');
    });
});
