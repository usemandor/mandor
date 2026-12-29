/**
 * The models as an agent makes and changes them: model-tools, create-models, model-changes,
 * model-lookup, model-uses-told, similar-names and similar-name.
 */
import { initRepo } from '@mandor/git';
import { createResponses, readModel, readModelSchemas } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { lastCommit, type McpSession, startMcpSession } from '../support/mcp-session.js';

const MADE = z.object({ id: z.string(), committed: z.boolean() });
const WRITTEN = z.looseObject({ id: z.string(), name: z.string(), hash: z.string() });
const CREATED = z.looseObject({ created: z.array(WRITTEN), committed: z.boolean() });
const ANSWER = z.record(z.string(), z.unknown());

const TOP = `${WORKSPACE}/_models`;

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

function create(models: object[], folder?: string) {
    const args = { workspace: WORKSPACE, models, ...(folder === undefined ? {} : { folder }) };

    return session.json('create_models', args, CREATED);
}

function read(name: string) {
    return session.json('get_model', { workspace: WORKSPACE, name }, WRITTEN);
}

async function folder(name: string): Promise<string> {
    return (await session.json('create_folder', { parent: TOP, name }, MADE)).id;
}

const ORDER = '{"type":"object","properties":{"line":{"$ref":"Line"}}}';
const LINE = '{"type":"string"}';

async function orderAndLine() {
    return create([
        { name: 'Order', schema: ORDER, description: 'What is bought.' },
        { name: 'Line', schema: LINE },
    ]);
}

describe('making models', () => {
    it('makes several in one commit, laid out, and they may call each other', async () => {
        const sales = await folder('Sales');
        const answer = await create(
            [
                { name: 'Order', schema: ORDER },
                { name: 'Line', schema: LINE, folder: TOP },
            ],
            sales,
        );

        expect(answer.committed).toBe(true);
        expect(answer['missingModels']).toBeUndefined();
        expect(answer.created.map(({ name }) => name)).toEqual(['Order', 'Line']);
        expect(answer.created[0]?.id).toBe(`${sales}/Order.model.yaml`);
        expect(answer.created[1]?.id).toBe(`${TOP}/Line.model.yaml`);
        expect((await readModel(fixture.root, WORKSPACE, 'Order')).schema).toContain('\n  ');
        expect(lastCommit(fixture.root)).toBe('create model Order and 1 more');
    });

    it('saves a schema that does not read, and says it and the name nothing has', async () => {
        const answer = await create([
            { name: 'Order', schema: '{"type":"nope"}' },
            { name: 'Line', schema: '{"$ref":"order"}' },
            { name: 'Cart', schema: '{"$ref":"Lin"}' },
        ]);

        expect(answer['schemaErrors']).toEqual([
            { at: '/Order/schema', error: expect.any(String) as string },
        ]);
        expect(answer['missingModels']).toEqual([
            { at: '/Line/schema', name: 'order', similar: 'Order' },
            { at: '/Cart/schema', name: 'Lin', similar: 'Line' },
        ]);
    });

    it('creates none when a name is taken, written twice or no name', async () => {
        await create([{ name: 'Order', schema: LINE }]);

        const told = await session.refusal('create_models', {
            workspace: WORKSPACE,
            models: [
                { name: 'Cart', schema: LINE },
                { name: 'order', schema: LINE },
                { name: 'cart', schema: LINE },
                { name: '.hidden', schema: LINE },
            ],
        });

        expect(told).toContain('Nothing was created.');
        expect(told).toContain('already named "order"');
        expect(told).toContain('already named "cart"');
        expect(told).toContain('".hidden" is no name of a model');
        expect([...(await readModelSchemas(fixture.root, WORKSPACE)).keys()]).toEqual(['Order']);
    });
});

describe('reading models', () => {
    it('lists them in their folders, each with its hash and description', async () => {
        const sales = await folder('Sales');

        await create([{ name: 'Order', schema: LINE, description: 'What is bought.' }], sales);

        const listed = await session.json('list_models', { workspace: WORKSPACE }, ANSWER);

        expect(listed).toMatchObject({
            id: TOP,
            models: [
                {
                    id: sales,
                    title: 'Sales',
                    models: [{ name: 'Order', description: 'What is bought.' }],
                },
            ],
        });
        expect(JSON.stringify(listed)).toContain('"hash":');
    });

    it('reads one with its schema and what calls it, and refuses one that is not there', async () => {
        await orderAndLine();

        await expect(read('Line')).resolves.toMatchObject({
            usedBy: [{ model: 'Order', at: [expect.any(String) as string] }],
        });
        await expect(
            session.refusal('get_model', { workspace: WORKSPACE, name: 'line' }),
        ).resolves.toContain('There is no model named "line"');
    });
});

describe('changing models', () => {
    it('changes what is sent, only over what was read', async () => {
        await orderAndLine();

        const { hash } = await read('Order');
        const target = { workspace: WORKSPACE, name: 'Order', expectedHash: hash };
        const answer = await session.json(
            'update_model',
            { ...target, schema: '{"$ref":"Lines"}', description: '' },
            WRITTEN,
        );

        expect(answer['missingModels']).toEqual([
            { at: '/Order/schema', name: 'Lines', similar: 'Line' },
        ]);
        expect((await readModel(fixture.root, WORKSPACE, 'Order')).description).toBeUndefined();
        expect(lastCommit(fixture.root)).toBe('update model Order');
        await expect(session.refusal('update_model', target)).resolves.toContain('changed since');
    });

    it('renames it in every schema that calls it, and lists the scripts that do not', async () => {
        await orderAndLine();
        await fixture.request('orders/create', {
            name: 'Create',
            method: 'POST',
            url: '{{baseUrl}}/orders',
            bodySchema: '{"$ref":"Line"}',
            scripts: { onResponse: { source: 'const shape = { $ref: "Line" };' } },
        });

        const { hash } = await read('Line');
        const answer = await session.json(
            'update_model',
            { workspace: WORKSPACE, name: 'Line', expectedHash: hash, newName: 'Row' },
            WRITTEN,
        );

        expect(answer['renamed']).toBe(2);
        expect(answer['review']).toEqual([
            {
                id: 'payments/orders/create',
                name: 'POST Create',
                at: ['/scripts/onResponse/source'],
            },
        ]);
        expect(answer.id).toBe(`${TOP}/Row.model.yaml`);
        expect((await readModel(fixture.root, WORKSPACE, 'Order')).schema).toContain('"Row"');
        expect(lastCommit(fixture.root)).toBe('rename model Row');
    });

    it('refuses a name another model has or none can take, and writes nothing', async () => {
        await orderAndLine();

        const { hash } = await read('Line');
        const target = { workspace: WORKSPACE, name: 'Line', expectedHash: hash };

        await expect(
            session.refusal('update_model', { ...target, newName: 'order' }),
        ).resolves.toContain('already named "order"');
        await expect(
            session.refusal('update_model', { ...target, newName: 'a b' }),
        ).resolves.toContain('no name of a model');
        await expect(read('Line')).resolves.toMatchObject({ hash });
    });

    it('deletes one in use and says where it was called from', async () => {
        await orderAndLine();

        const { hash } = await read('Line');
        const answer = await session.json(
            'delete_model',
            { workspace: WORKSPACE, name: 'Line', expectedHash: hash },
            ANSWER,
        );

        expect(answer).toMatchObject({ deleted: 'Line', usedBy: [{ model: 'Order' }] });
        expect(lastCommit(fixture.root)).toBe('delete model Line');
        expect([...(await readModelSchemas(fixture.root, WORKSPACE)).keys()]).toEqual(['Order']);
    });
});

describe('the folders of models', () => {
    it('are made, filled by move_node, and deleted only when empty', async () => {
        const sales = await folder('Sales');

        await create([{ name: 'Order', schema: LINE }]);

        const moved = await session.json(
            'move_node',
            { id: `${TOP}/Order.model.yaml`, parent: sales },
            ANSWER,
        );

        expect(moved).toMatchObject({ id: `${sales}/Order.model.yaml`, kind: 'model' });
        expect(lastCommit(fixture.root)).toBe('move model Order to Sales');
        await expect(session.refusal('delete_folder', { id: sales })).resolves.toContain(
            'delete_model',
        );
        await session.json('move_node', { id: moved['id'], parent: TOP }, ANSWER);
        await expect(session.json('delete_folder', { id: sales }, ANSWER)).resolves.toMatchObject({
            deleted: sales,
        });
    });

    it('never takes a doc, nor gives a model to the docs', async () => {
        await create([{ name: 'Order', schema: LINE }]);

        await expect(
            session.refusal('move_node', {
                id: `${TOP}/Order.model.yaml`,
                parent: `${WORKSPACE}/_docs`,
            }),
        ).resolves.toContain('A folder of models');
    });
});

describe('a request that calls a shared response nobody has', () => {
    it('is told which name it resembles when the request is written again', async () => {
        await createResponses(fixture.root, WORKSPACE, [{ name: 'NotFound', status: '404' }]);
        await fixture.file(
            'orders/refund.yaml',
            'kind: request\nname: Refund\nmethod: GET\nurl: /refunds\nexamples:\n  - $ref: NotFoun\n',
        );

        const id = `${WORKSPACE}/orders/refund`;
        const { hash } = await session.json('get_item', { id }, WRITTEN.pick({ hash: true }));
        const written = await session.json(
            'update_request',
            { id, expectedHash: hash, url: '{{baseUrl}}/refunds' },
            ANSWER,
        );

        expect(written['missingResponses']).toEqual([
            { at: '/examples/NotFoun', name: 'NotFoun', similar: 'NotFound' },
        ]);
    });
});

describe('a request that calls models', () => {
    it('is told which name no model has, and which it uses when it is read', async () => {
        await orderAndLine();

        const written = await session.json(
            'create_request',
            {
                parent: 'payments/orders',
                name: 'Refund',
                url: '{{baseUrl}}/refunds',
                bodySchema: '{"$ref":"Ordr"}',
                examples: [{ name: 'ok', status: '200', schema: '{"$ref":"Line"}' }],
            },
            WRITTEN.omit({ name: true }),
        );

        expect(written['missingModels']).toEqual([
            { at: '/bodySchema', name: 'Ordr', similar: 'Order' },
        ]);
        await expect(session.json('get_item', { id: written.id }, ANSWER)).resolves.toMatchObject({
            models: ['Line', 'Ordr'],
        });
    });
});
