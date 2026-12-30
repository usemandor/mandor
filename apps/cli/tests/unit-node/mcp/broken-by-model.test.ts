/** What a new schema of a model breaks, as update_model answers it: broken-by-model. */
import { initRepo } from '@mandor/git';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

const MADE = z.object({ id: z.string() });
const READ = z.looseObject({ hash: z.string() });
const ANSWER = z.record(z.string(), z.unknown());

const ORDER = '{"type":"object","properties":{"id":{"type":"integer"}}}';
const STRICT = '{"type":"object","required":["extra"],"properties":{"id":{"type":"integer"}}}';

let fixture: CliFixture;
let session: McpSession;

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedOrders(fixture);
    session = await startMcpSession(fixture.appData);
    await initRepo(fixture.root);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

/** A request whose three examples call the model; the last one does not meet it already. */
async function requestCalling(schema: string): Promise<void> {
    const { id } = await session.json(
        'create_collection',
        { workspace: WORKSPACE, name: 'Shop' },
        MADE,
    );
    const bodies = ['{"id":1}', '{"id":1,"extra":true}', '{"id":"one"}'];
    const examples = bodies.map((body, index) => ({
        name: String(index),
        status: '200',
        body,
        schema,
    }));

    await session.json(
        'create_request',
        { parent: id, name: 'add', method: 'GET', url: 'http://x.test/add', examples },
        ANSWER,
    );
}

async function changedOrder(change: object): Promise<Record<string, unknown>> {
    const asked = { workspace: WORKSPACE, name: 'Order' };
    const { hash } = await session.json('get_model', asked, READ);

    return session.json('update_model', { ...asked, expectedHash: hash, ...change }, ANSWER);
}

describe('changing the schema of a model', () => {
    beforeEach(async () => {
        const models = [{ name: 'Order', schema: ORDER }];

        await session.json('create_models', { workspace: WORKSPACE, models }, ANSWER);
        await requestCalling('{"$ref":"Order"}');
    });

    it('tells the examples that stop meeting it, and none that did not meet it already', async () => {
        const answer = await changedOrder({ newName: 'Cart', schema: STRICT });

        expect(answer['brokenExamplesCount']).toBe(1);
        expect(answer['brokenExamples']).toEqual([
            expect.objectContaining({ item: 'Shop/GET add', at: '/examples/0' }),
        ]);
    });

    it('says nothing of examples when no schema is sent', async () => {
        const answer = await changedOrder({ description: 'What is bought.' });

        expect(answer['brokenExamplesCount']).toBeUndefined();
    });
});
