/**
 * An example that calls a shared response, as an agent reads it and sends it back: called-examples,
 * example-change, sent-examples, shared-example and item-writes.
 */
import { readFile } from 'node:fs/promises';

import { initRepo } from '@mandor/git';
import { itemFile } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

const READ = z.looseObject({
    hash: z.string(),
    item: z.looseObject({ examples: z.array(z.record(z.string(), z.unknown())) }),
});
const ANSWER = z.record(z.string(), z.unknown());

const SHOP = `${WORKSPACE}/orders`;
const CREATE = `${SHOP}/create`;

const OWN = {
    name: 'Created',
    status: '201',
    body: '{"id":1}',
    description: 'Made.',
    headers: [{ name: 'Location', value: '/orders/1', schema: '{"type":"string"}' }],
    cookies: [{ name: 'trace', value: 'a1', httpOnly: true, secure: false }],
    schema: '{"type":"object"}',
    request: { query: [{ key: 'dry', value: 'true' }] },
};

const CALL = { name: 'Invalid', shared: 'Invalid', status: '400' };

let fixture: CliFixture;
let session: McpSession;

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedOrders(fixture);
    session = await startMcpSession(fixture.appData);
    await initRepo(fixture.root);

    await session.json(
        'save_response',
        { workspace: WORKSPACE, name: 'Invalid', status: '400', body: '{"error":"bad"}' },
        ANSWER,
    );
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

function read(id = CREATE) {
    return session.json('get_item', { id }, READ);
}

async function update(fields: Record<string, unknown>) {
    const { hash } = await read();

    return session.json('update_request', { id: CREATE, expectedHash: hash, ...fields }, ANSWER);
}

async function refusedExample(fields: Record<string, unknown>) {
    const { hash } = await read();

    return session.refusal('save_example', { id: CREATE, expectedHash: hash, ...fields });
}

function file(path = 'orders/create'): Promise<string> {
    return readFile(itemFile(fixture.root, WORKSPACE, path), 'utf8');
}

function usedBy() {
    const asked = { workspace: WORKSPACE, name: 'Invalid' };

    return session.json('get_response', asked, z.looseObject({ usedByCount: z.number() }));
}

describe('an example that calls a shared response', () => {
    it('is read by name, the response it calls and its status, and nothing of the answer', async () => {
        await update({ examples: [OWN, CALL] });

        const [own, called] = (await read()).item.examples;

        expect(own).toMatchObject({ name: 'Created', status: '201' });
        expect(called).toEqual(CALL);
    });

    it('sent back as read leaves the file byte for byte, and one more only adds', async () => {
        await update({ examples: [OWN, CALL] });

        const before = await file();
        const { item } = await read();

        await update({ examples: item.examples });

        expect(await file()).toBe(before);
        expect(await usedBy()).toMatchObject({ usedByCount: 1 });

        await update({ examples: [...item.examples, { name: 'Late', status: '504' }] });

        const after = await file();
        const added = after.split('\n').filter((line) => !before.split('\n').includes(line));

        expect(added.join('\n')).toContain('name: Late');
        expect(after).toContain('  - $ref: Invalid\n');
        expect(await usedBy()).toMatchObject({ usedByCount: 1 });
    });

    it('is saved in the form it was read, and made with it', async () => {
        await update({ examples: [CALL] });

        const before = await file();
        const { hash } = await read();

        await session.json('save_example', { id: CREATE, expectedHash: hash, ...CALL }, ANSWER);

        expect(await file()).toBe(before);

        const made = { parent: SHOP, name: 'Refund', url: '/refunds', examples: [CALL] };
        const { id } = await session.json(
            'create_request',
            made,
            z.looseObject({ id: z.string() }),
        );

        expect((await read(id)).item.examples).toEqual([CALL]);
    });

    it('stays when an edit of the request sends no examples, and goes when it sends none', async () => {
        await update({ examples: [OWN, CALL] });
        await update({ name: 'Create one' });
        expect((await read()).item.examples).toHaveLength(2);

        await update({ examples: [] });
        expect(await file()).not.toContain('examples:');
    });

    it('refuses another status, which only save_response changes', async () => {
        await update({ examples: [CALL] });

        const other = { ...CALL, status: '422' };
        const { hash } = await read();
        const sent = { id: CREATE, expectedHash: hash, examples: [other] };

        expect(await session.refusal('update_request', sent)).toContain(
            '"Invalid" answers 400, not 422: change it with save_response',
        );
        expect(await refusedExample(other)).toContain('change it with save_response');
    });

    it('that calls one which is gone says no status, and is taken back as it is', async () => {
        const gone = { name: 'Gone', shared: 'Gone' };

        await update({ examples: [gone] });

        const before = await file();

        expect((await read()).item.examples).toEqual([gone]);

        await update({ examples: [gone] });

        const { hash } = await read();

        await session.json('save_example', { id: CREATE, expectedHash: hash, ...gone }, ANSWER);

        expect(await file()).toBe(before);
    });
});
