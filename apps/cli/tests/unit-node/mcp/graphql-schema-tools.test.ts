import { readFile } from 'node:fs/promises';

import { listSavedGraphqlSchemas, savedGraphqlSchemaFiles } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { lastCommit, type McpSession, startMcpSession } from '../support/mcp-session.js';

const SAVED = z.object({ id: z.string(), hash: z.string(), committed: z.boolean() });
const LISTED = z.object({
    schemas: z.array(z.object({ id: z.string(), name: z.string(), hash: z.string() })),
});
const ONE = z.object({ name: z.string(), sdl: z.string(), hash: z.string() });
const SDL = 'type Query {\n  order(id: ID!): String\n}\n';

let fixture: CliFixture;
let session: McpSession;

const committed = committedFixtures('request');

beforeEach(async () => {
    fixture = await committed();
    session = await startMcpSession(fixture.appData);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

function save(args: Record<string, unknown>): Promise<z.infer<typeof SAVED>> {
    return session.json('save_graphql_schema', { workspace: WORKSPACE, ...args }, SAVED);
}

async function names(workspace: string = WORKSPACE): Promise<string[]> {
    const { schemas } = await listSavedGraphqlSchemas(fixture.root, workspace);

    return schemas.map(({ name }) => name);
}

describe('the saved GraphQL schemas an agent keeps', () => {
    it('saves one, reads it back, renames and rewrites it, and takes it away', async () => {
        const made = await save({ name: 'Orders', sdl: SDL });
        const files = savedGraphqlSchemaFiles(fixture.root, WORKSPACE, made.id);

        expect(await readFile(files.sdl, 'utf8')).toContain('order(id: ID!)');
        expect(lastCommit(fixture.root)).toContain('Orders');

        const listed = await session.json('list_graphql_schemas', { workspace: WORKSPACE }, LISTED);
        const one = await session.json(
            'list_graphql_schemas',
            { workspace: WORKSPACE, id: made.id },
            ONE,
        );

        expect(listed.schemas).toEqual([{ id: made.id, name: 'Orders', hash: made.hash }]);
        expect(one.sdl).toContain('order(id: ID!)');

        const renamed = await save({ id: made.id, expectedHash: made.hash, name: 'Shop' });
        const rewritten = await save({
            id: made.id,
            expectedHash: renamed.hash,
            sdl: 'type Query { ping: Int }',
        });

        expect(await names()).toEqual(['Shop']);
        expect(await readFile(files.sdl, 'utf8')).toContain('ping');

        await session.json(
            'delete_graphql_schema',
            { workspace: WORKSPACE, id: made.id, expectedHash: rewritten.hash },
            z.object({ deleted: z.string() }),
        );

        expect(await names()).toEqual([]);
    });

    it('keeps the schemas of a Realtime workspace too', async () => {
        await session.json(
            'save_graphql_schema',
            { workspace: 'chat', name: 'Events', sdl: SDL },
            SAVED,
        );

        const listed = await session.json('list_graphql_schemas', { workspace: 'chat' }, LISTED);

        expect(listed.schemas.map(({ name }) => name)).toEqual(['Events']);
    });

    it.each([
        ['a text that is no schema', { name: 'Bad', sdl: 'hello' }, 'no GraphQL schema'],
        ['a new one without its sdl', { name: 'Bad' }, 'name and its sdl'],
        ['a schema it lacks', { id: 'nope', expectedHash: 'x', name: 'Bad' }, 'no saved'],
    ])('refuses %s, and saves nothing', async (_what, args, said) => {
        const answer = await session.refusal('save_graphql_schema', {
            workspace: WORKSPACE,
            ...args,
        });

        expect(answer).toContain(said);
        expect(await names()).toEqual([]);
    });

    it('writes and deletes nothing over a schema changed since it was read', async () => {
        const { id } = await save({ name: 'Orders', sdl: SDL });
        const stale = { workspace: WORKSPACE, id, expectedHash: 'stale' };

        expect(await session.refusal('save_graphql_schema', { ...stale, name: 'Other' })).toContain(
            'changed since',
        );
        expect(await session.refusal('delete_graphql_schema', stale)).toContain('changed since');
        expect(await names()).toEqual(['Orders']);
    });
});
