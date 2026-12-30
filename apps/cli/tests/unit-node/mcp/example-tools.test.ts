import { readFile, writeFile } from 'node:fs/promises';

import { parseSendableItem, type RequestExample } from '@mandor/schema';
import { itemFile, readItem } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, WORKSPACE } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { lastCommit, type McpSession, startMcpSession } from '../support/mcp-session.js';

const WRITTEN = z.object({ id: z.string(), hash: z.string(), committed: z.boolean() });
const SAVED = WRITTEN.extend({ name: z.string() });
const ANY = z.unknown();
const ID = 'payments/orders/create';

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

function pathOf(id: string): string {
    return id.replace(`${WORKSPACE}/`, '');
}

async function fileOf(id: string): Promise<string> {
    return readFile(itemFile(fixture.root, WORKSPACE, pathOf(id)), 'utf8');
}

/** The examples the app reads from the file of a request of either kind. */
async function examplesAt(id: string): Promise<RequestExample[]> {
    const item = await readItem(fixture.root, WORKSPACE, pathOf(id));

    return parseSendableItem(item).examples;
}

async function hashOf(id: string): Promise<string> {
    return (await session.json('get_item', { id }, WRITTEN.pick({ hash: true }))).hash;
}

async function save(
    args: Record<string, unknown>,
    id: string = ID,
): Promise<z.infer<typeof SAVED>> {
    return session.json('save_example', { id, expectedHash: await hashOf(id), ...args }, SAVED);
}

describe('the examples an agent writes', () => {
    it('adds an example with what a new one of the app holds', async () => {
        const saved = await save({ name: 'Created' });

        expect(saved.name).toBe('Created');
        expect(saved.committed).toBe(true);
        expect(await examplesAt(ID)).toEqual([
            { name: 'Created', status: '200', contentType: 'application/json', body: '' },
        ]);
        expect(lastCommit(fixture.root)).toBe('update item Create');
    });

    it('keeps everything an example holds, with what it changes of its request', async () => {
        const example = {
            name: 'Not found',
            status: '404',
            contentType: 'application/problem+json',
            body: '{"title":"Not found"}',
            headers: [{ name: 'X-Trace', value: '1', description: 'Who asked.' }],
            cookies: [{ name: 'sid', value: 'a', httpOnly: true, secure: false }],
            schema: '{\n  "type": "object"\n}',
            request: {
                pathParams: [{ key: 'id', value: '999', enabled: true }],
                auth: { type: 'none' },
                settings: { timeoutMs: 100 },
                body: { type: 'json', content: '{}' },
                description: 'An order nobody made.',
            },
        };

        await save(example);

        const body = '{\n  "title": "Not found"\n}';

        expect(await examplesAt(ID)).toEqual([{ ...example, body }]);
    });

    it('writes a schema sent in one line laid out, as a person reads it', async () => {
        await save({ name: 'Created', schema: '{"type":"object"}' });

        expect((await examplesAt(ID))[0]?.schema).toBe('{\n  "type": "object"\n}');
    });

    it('changes only the fields sent of one example and leaves the others', async () => {
        await save({ name: '200', body: '{"ok":true}' });
        await save({ name: '404', status: '404', body: '{}', schema: '{}' });
        await save({ name: '404', body: '{"missing":true}', schema: null });

        expect(await examplesAt(ID)).toEqual([
            {
                name: '200',
                status: '200',
                contentType: 'application/json',
                body: '{\n  "ok": true\n}',
            },
            {
                name: '404',
                status: '404',
                contentType: 'application/json',
                body: '{\n  "missing": true\n}',
            },
        ]);
    });

    it('writes what an example says of itself and of its status, and takes it away', async () => {
        const said = { description: 'The order', responseDescription: 'Every order' };

        await save({ name: 'a', ...said });

        expect(await examplesAt(ID)).toMatchObject([said]);

        await save({ name: 'a', description: null });

        const [kept] = await examplesAt(ID);

        expect(kept).not.toHaveProperty('description');
        expect(kept?.responseDescription).toBe('Every order');
    });

    it('renames an example, numbering a name another one wears', async () => {
        await save({ name: 'a' });
        await save({ name: 'b' });

        expect((await save({ name: 'b', newName: 'a' })).name).toBe('a (2)');
        expect((await examplesAt(ID)).map((example) => example.name)).toEqual(['a', 'a (2)']);
    });

    it('deletes one example by its name', async () => {
        await save({ name: 'a' });
        await save({ name: 'b' });

        await session.json(
            'delete_example',
            { id: ID, expectedHash: await hashOf(ID), name: 'a' },
            SAVED,
        );

        expect((await examplesAt(ID)).map((example) => example.name)).toEqual(['b']);

        await session.json(
            'delete_example',
            { id: ID, expectedHash: await hashOf(ID), name: 'b' },
            SAVED,
        );

        expect(await fileOf(ID)).not.toContain('examples');
    });

    it('refuses to delete an example that is not there, saying which there are', async () => {
        await save({ name: 'a' });

        expect(
            await session.refusal('delete_example', {
                id: ID,
                expectedHash: await hashOf(ID),
                name: 'z',
            }),
        ).toContain('"a"');
    });

    it('writes nothing over a request changed since it was read', async () => {
        const expectedHash = await hashOf(ID);
        const file = itemFile(fixture.root, WORKSPACE, pathOf(ID));

        await writeFile(file, (await readFile(file, 'utf8')).replace('step=create', 'step=app'));

        expect(
            await session.refusal('save_example', { id: ID, expectedHash, name: 'x' }),
        ).toContain('changed since');
        expect(await examplesAt(ID)).toEqual([]);
    });

    it('keeps the operation an example of a GraphQL request changes, and takes no body', async () => {
        const { id } = await session.json(
            'create_graphql_request',
            { parent: 'payments/orders', name: 'Hero' },
            WRITTEN,
        );
        const graphql = { query: '{ hero { id } }', variables: '{}' };

        await save({ name: 'one', request: { graphql } }, id);

        expect((await examplesAt(id))[0]?.request).toEqual({ graphql });
        expect(
            await session.refusal('save_example', {
                id,
                expectedHash: await hashOf(id),
                name: 'two',
                request: { body: { type: 'none' } },
            }),
        ).toContain('graphql');
    });

    it('refuses a GraphQL operation on a request of HTTP, and examples on a message', async () => {
        expect(
            await session.refusal('save_example', {
                id: ID,
                expectedHash: await hashOf(ID),
                name: 'x',
                request: { graphql: { query: '', variables: '' } },
            }),
        ).toContain('body');

        await fixture.file('orders/note.yaml', 'kind: note\nname: Note\n');

        expect(
            await session.refusal('save_example', {
                id: 'payments/orders/note',
                expectedHash: await hashOf('payments/orders/note'),
                name: 'x',
            }),
        ).toContain('keeps no examples');
    });

    /** A file from before an example owned its schema: the map moves into them on the first write. */
    it('moves the schemas an old file kept per status into its examples', async () => {
        await fixture.file(
            'orders/old.yaml',
            [
                'kind: request',
                'name: Old',
                'examples:',
                "    - name: ok\n      status: '200'\n      contentType: text/plain\n      body: a",
                'responseSchemas:',
                "    '200': '{}'",
                '',
            ].join('\n'),
        );

        await save({ name: 'ok', body: 'b' }, 'payments/orders/old');

        expect(await fileOf('payments/orders/old')).not.toContain('responseSchemas');
        expect((await examplesAt('payments/orders/old'))[0]).toMatchObject({
            body: 'b',
            schema: '{}',
        });
    });
});

describe('the examples a request is made with', () => {
    const EXAMPLES = [
        { name: 'OK', body: '{"id":1}' },
        { name: 'Missing', status: '404', body: '{}' },
    ];
    const WHOLE = [
        { name: 'OK', status: '200', contentType: 'application/json', body: '{\n  "id": 1\n}' },
        { name: 'Missing', status: '404', contentType: 'application/json', body: '{}' },
    ];

    it.each([
        ['create_request', { method: 'GET', url: 'https://a.test' }],
        ['create_graphql_request', { url: 'https://a.test/graphql' }],
    ])('%s takes them all in one call and one commit', async (tool, args) => {
        const made = await session.json(
            tool,
            { parent: 'payments/orders', name: 'Get', examples: EXAMPLES, ...args },
            WRITTEN,
        );

        expect(await examplesAt(made.id)).toEqual(WHOLE);
        expect(made.hash).toBe(await hashOf(made.id));
    });

    it.each([
        [
            'a name given twice',
            [{ name: 'OK' }, { name: 'OK' }],
            'already has an example named "OK": use another name',
        ],
        [
            'an override it lacks',
            [{ name: 'OK', request: { graphql: { query: '{a}' } } }],
            'graphql',
        ],
        ['a field it lacks', [{ name: 'OK', statusCode: 200 }], 'statusCode'],
    ])('makes no request for %s', async (_what, examples, said) => {
        const before = await session.json('list_items', { under: 'payments/orders' }, ANY);
        const answer = await session.refusal('create_request', {
            parent: 'payments/orders',
            name: 'Get',
            examples,
        });

        expect(answer).toContain(said);
        expect(await session.json('list_items', { under: 'payments/orders' }, ANY)).toEqual(before);
    });
});
