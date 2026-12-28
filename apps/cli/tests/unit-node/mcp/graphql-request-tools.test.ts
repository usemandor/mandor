import { readFile } from 'node:fs/promises';

import { parseGraphqlRequestItem, type GraphqlRequestItem } from '@mandor/schema';
import { contentHashOf, itemFile, readItem } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, WORKSPACE } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { lastCommit, type McpSession, startMcpSession } from '../support/mcp-session.js';

const WRITTEN = z.object({ id: z.string(), hash: z.string(), committed: z.boolean() });

const HERO = {
    query: 'query Hero($id: ID!) { hero(id: $id) { name } }',
    variables: '{\n  "id": "1"\n}',
    operationName: 'Hero',
};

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

/** The GraphQL request the app reads from the file of an id the tool answered. */
async function graphqlAt(id: string): Promise<GraphqlRequestItem> {
    return parseGraphqlRequestItem(await readItem(fixture.root, WORKSPACE, pathOf(id)));
}

async function fileOf(id: string): Promise<string> {
    return readFile(itemFile(fixture.root, WORKSPACE, pathOf(id)), 'utf8');
}

async function created(): Promise<z.infer<typeof WRITTEN>> {
    return session.json(
        'create_graphql_request',
        {
            parent: 'payments/orders',
            name: 'Hero',
            url: '{{baseUrl}}/graphql',
            headers: [{ key: 'X-Trace', value: '1' }],
            graphql: HERO,
            schema: 'github',
            tags: ['smoke'],
        },
        WRITTEN,
    );
}

describe('registering GraphQL requests from an agent', () => {
    it('makes a GraphQL request the app reads, with its operation and saved schema', async () => {
        const written = await created();

        expect(written.committed).toBe(true);
        expect(written.hash).toBe(contentHashOf(await fileOf(written.id)));
        expect(await fileOf(written.id)).toContain('kind: graphql');
        expect(await graphqlAt(written.id)).toMatchObject({
            name: 'Hero',
            url: '{{baseUrl}}/graphql',
            headers: [{ key: 'X-Trace', value: '1', enabled: true }],
            graphql: HERO,
            schema: 'github',
        });
        expect(lastCommit(fixture.root)).toBe('create item Hero');
    });

    /** The `schema` of a GraphQL request is the id of a saved one, never a JSON Schema. */
    it('checks the query against the saved schema it names, not the id as a schema', async () => {
        const saved = await session.json(
            'save_graphql_schema',
            { workspace: WORKSPACE, name: 'Heroes', sdl: 'type Query { hero: String }\n' },
            WRITTEN,
        );
        const written = await session.json(
            'create_graphql_request',
            {
                parent: 'payments/orders',
                name: 'Wrong',
                graphql: { query: 'query { villain }' },
                schema: saved.id,
            },
            WRITTEN.extend({
                schemaErrors: z.unknown().optional(),
                queryErrors: z.array(z.object({ line: z.number(), error: z.string() })),
            }),
        );

        expect(written.schemaErrors).toBeUndefined();
        expect(written.queryErrors).toEqual([
            { line: 1, error: expect.stringContaining('villain') as string },
        ]);
    });

    it('lists it and reads it back as a GraphQL request, with its operation', async () => {
        const { id } = await created();
        const listed = await session.call('list_items', { under: 'payments/orders' });
        const read = await session.call('get_item', { id });

        expect(listed.text).toContain('"itemKind":"graphql"');
        expect(read.text).toContain('"kind":"graphql"');
        expect(read.text).toContain('Hero($id: ID!)');
    });

    it('makes a GraphQL request with nothing but a name, an empty operation', async () => {
        const { id } = await session.json(
            'create_graphql_request',
            { parent: 'payments/orders', name: 'Blank' },
            WRITTEN,
        );

        expect(await graphqlAt(id)).toMatchObject({ graphql: { query: '', variables: '' } });
    });

    it('changes only the fields an update names, the operation whole when it names it', async () => {
        const first = await created();
        const written = await session.json(
            'update_graphql_request',
            {
                id: first.id,
                expectedHash: first.hash,
                graphql: { query: '{ hero { id } }', variables: '' },
            },
            WRITTEN,
        );

        expect(await graphqlAt(written.id)).toMatchObject({
            name: 'Hero',
            url: '{{baseUrl}}/graphql',
            headers: [{ key: 'X-Trace', value: '1', enabled: true }],
            graphql: { query: '{ hero { id } }', variables: '' },
            schema: 'github',
        });
        expect(written.hash).not.toBe(first.hash);
        expect(lastCommit(fixture.root)).toBe('update item Hero');
    });

    it('keeps the auth the agent sends with a GraphQL request', async () => {
        const auth = { type: 'bearer', token: '{{token}}' };
        const { id } = await session.json(
            'create_graphql_request',
            { parent: 'payments/orders', name: 'Guarded', auth },
            WRITTEN,
        );

        expect((await graphqlAt(id)).auth).toEqual(auth);
    });

    it('writes its settings, and takes away the saved schema sent as null', async () => {
        const first = await created();

        await session.json(
            'update_graphql_request',
            {
                id: first.id,
                expectedHash: first.hash,
                settings: { validateTls: false },
                schema: null,
            },
            WRITTEN,
        );

        expect(await graphqlAt(first.id)).toMatchObject({ settings: { validateTls: false } });
        expect((await graphqlAt(first.id)).schema).toBeUndefined();
    });

    it('refuses a GraphQL request the app would not read, and writes nothing', async () => {
        const answer = await session.call('create_graphql_request', {
            parent: 'payments/orders',
            name: 'Bad',
            schema: 'not a slug!',
        });

        expect(answer.isError).toBe(true);
        expect(answer.text).toContain('schema');
        expect((await session.call('list_items', { workspace: 'Payments' })).text).not.toContain(
            'Bad',
        );
    });

    it('refuses to turn a request of HTTP into a GraphQL request, and the other way', async () => {
        const http = await session.json(
            'get_item',
            { id: 'payments/orders/create' },
            WRITTEN.pick({ hash: true }),
        );
        const { id, hash } = await created();

        expect(
            await session.refusal('update_graphql_request', {
                id: 'payments/orders/create',
                expectedHash: http.hash,
                url: 'x',
            }),
        ).toContain('is a request, not a graphql');
        expect(
            await session.refusal('update_request', { id, expectedHash: hash, url: 'x' }),
        ).toContain('is a graphql, not a request');
    });

    it('reads an old request with a GraphQL body as a GraphQL request, to update it', async () => {
        await fixture.file(
            'orders/old.yaml',
            [
                'kind: request',
                'name: Old',
                'method: POST',
                'url: http://localhost/graphql',
                'body:',
                '  type: graphql',
                '  query: "{ hero }"',
                '  variables: ""',
                '',
            ].join('\n'),
        );

        const { hash } = await session.json(
            'get_item',
            { id: 'payments/orders/old' },
            WRITTEN.pick({ hash: true }),
        );
        const written = await session.json(
            'update_graphql_request',
            { id: 'payments/orders/old', expectedHash: hash, name: 'Renamed' },
            WRITTEN,
        );

        expect(await graphqlAt(written.id)).toMatchObject({
            name: 'Renamed',
            graphql: { query: '{ hero }' },
        });
    });
});
