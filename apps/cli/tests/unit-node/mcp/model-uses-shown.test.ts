/**
 * A model called from everywhere, as an agent reads it: how many call it and the first of them,
 * unless it asks for every one. model-tools and model-uses-told.
 */
import { initRepo } from '@mandor/git';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

const ANSWER = z.looseObject({
    hash: z.string().optional(),
    usedBy: z.array(z.unknown()).optional(),
    usedByCount: z.number().optional(),
    review: z.array(z.unknown()).optional(),
    reviewCount: z.number().optional(),
});

const SHOWN = 20;
const CALLERS = 25;

let fixture: CliFixture;
let session: McpSession;

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedOrders(fixture);
    session = await startMcpSession(fixture.appData);
    await initRepo(fixture.root);

    const callers = Array.from({ length: CALLERS }, (_, at) => ({
        name: `Caller${String(at)}`,
        schema: '{"$ref":"Line"}',
    }));
    const models = [{ name: 'Line', schema: '{"type":"string"}' }, ...callers];

    await session.json('create_models', { workspace: WORKSPACE, models }, z.looseObject({}));
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

function call(tool: string, args: object) {
    return session.json(tool, { workspace: WORKSPACE, name: 'Line', ...args }, ANSWER);
}

describe('the uses of a model called from many places', () => {
    it('are counted and the first ones shown when it is read, all of them when asked', async () => {
        const first = await call('get_model', {});
        const every = await call('get_model', { allUses: true });

        expect(first).toMatchObject({ usedByCount: CALLERS });
        expect(first.usedBy).toEqual(every.usedBy?.slice(0, SHOWN));
        expect(every.usedBy).toHaveLength(CALLERS);
    });

    it('are told the same way when it is deleted', async () => {
        const { hash } = await call('get_model', {});
        const answer = await call('delete_model', { expectedHash: hash });

        expect(answer.usedByCount).toBe(CALLERS);
        expect(answer.usedBy).toHaveLength(SHOWN);
    });

    it('are told the same way in the scripts a rename leaves to review', async () => {
        for (let at = 0; at < CALLERS; at += 1) {
            await fixture.request(`orders/r${String(at)}`, {
                name: `R${String(at)}`,
                method: 'GET',
                url: '{{baseUrl}}/orders',
                scripts: { onResponse: { source: 'const a = { $ref: "Line" };' } },
            });
        }

        const { hash } = await call('get_model', {});
        const answer = await call('update_model', { expectedHash: hash, newName: 'Row' });
        const named = z.object({ name: z.string() });

        expect(z.array(z.looseObject({})).parse(answer.review)).not.toHaveLength(0);
        expect(named.parse(answer.review?.[0]).name).toMatch(/^GET R\d+$/);

        expect(answer.reviewCount).toBe(CALLERS);
        expect(answer.review).toHaveLength(SHOWN);
    });
});
