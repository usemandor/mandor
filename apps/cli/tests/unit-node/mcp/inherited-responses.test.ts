// `get_item` of a request under a collection with responses of its own (`inherited-responses.ts`):
// the ones it takes come apart and short, and it can set a code aside.
import { initRepo } from '@mandor/git';
import { writeFolderSettings } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

const ID = 'payments/orders/create';
const ITEM = z.object({
    hash: z.string(),
    item: z.record(z.string(), z.unknown()),
    inherited: z
        .array(
            z.object({
                status: z.string(),
                name: z.string(),
                from: z.string(),
                fromId: z.string(),
            }),
        )
        .optional(),
});

let fixture: CliFixture;
let session: McpSession;

beforeEach(async () => {
    fixture = await startCliFixture();
    session = await startMcpSession(fixture.appData);
    await seedOrders(fixture);
    await writeFolderSettings(fixture.root, WORKSPACE, 'orders', {
        responses: [
            { name: 'Unauthorized', status: '401', contentType: 'application/json', body: 'no' },
            { name: 'Broken', status: '500', contentType: 'application/json', body: 'oh' },
        ],
    });
    await initRepo(fixture.root);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

function read(args: Record<string, unknown> = {}): Promise<z.infer<typeof ITEM>> {
    return session.json('get_item', { id: ID, ...args }, ITEM);
}

async function update(tool: string, fields: Record<string, unknown>): Promise<void> {
    const { hash } = await read();

    await session.call(tool, { id: ID, expectedHash: hash, ...fields });
}

describe('the responses a request takes from above, as an agent reads them', () => {
    it('come apart from its own, each with where it is written and nothing else', async () => {
        const answer = await read();

        expect(answer.inherited).toEqual([
            { status: '401', name: 'Unauthorized', from: 'Orders', fromId: 'payments/orders' },
            { status: '500', name: 'Broken', from: 'Orders', fromId: 'payments/orders' },
        ]);
        expect(answer.item).not.toHaveProperty('examples.0');
    });

    it('leave out a code the request answers itself or sets aside, until it takes it back', async () => {
        await update('update_request', {
            examples: [{ name: 'Mine', status: '401' }],
            notInheritedResponses: ['500'],
        });

        expect((await read()).inherited).toBeUndefined();
        expect((await read()).item).toMatchObject({ notInheritedResponses: ['500'] });

        await update('update_request', { notInheritedResponses: [] });

        expect((await read()).inherited).toMatchObject([{ status: '500' }]);
        expect((await read()).item).not.toHaveProperty('notInheritedResponses');
    });

    it('are told only where the examples are read', async () => {
        expect((await read({ fields: ['url'] })).inherited).toBeUndefined();
        expect((await read({ fields: ['examples'] })).inherited).toHaveLength(2);
    });
});
