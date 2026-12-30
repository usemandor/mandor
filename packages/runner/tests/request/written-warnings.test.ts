import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { GRAPHQL_REQUEST_ITEM_KIND } from '@mandor/schema';
import { createResponses, writeSavedGraphqlSchema } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    modelsCalledBy,
    writtenSchemaWarnings,
    writtenWarnings,
} from '../../src/request/written-warnings.js';

const ORDER = JSON.stringify({
    type: 'object',
    required: ['status'],
    properties: { id: { type: 'integer' }, status: { type: 'string' } },
});

const NOWHERE = { root: '', workspaceId: '' };

function warningsOf(body: Record<string, unknown>) {
    return writtenWarnings({ kind: 'request', body }, NOWHERE);
}

function example(fields: object) {
    return { name: 'ok', status: '200', contentType: 'application/json', body: '', ...fields };
}

describe('what a write says of what it wrote', () => {
    it('says nothing when the schemas read and the examples meet them', async () => {
        const examples = [example({ schema: ORDER, body: '{"status":"paid"}' })];

        await expect(warningsOf({ bodySchema: ORDER, examples })).resolves.toEqual({});
    });

    it('names the example that does not meet its schema, and where', async () => {
        const examples = [example({ schema: ORDER, body: '{"id":5}' })];
        const warnings = await warningsOf({ examples });

        expect(warnings.exampleMismatches).toEqual([
            {
                example: 'ok',
                differences: [expect.objectContaining({ field: '/status', got: 'missing' })],
            },
        ]);
    });

    it('says how many more differences there are than the ones it tells', async () => {
        const numbers = JSON.stringify({ type: 'array', items: { type: 'integer' } });
        const body = JSON.stringify(Array.from({ length: 25 }, () => 'x'));
        const warnings = await warningsOf({ examples: [example({ schema: numbers, body })] });

        expect(warnings.exampleMismatches?.[0]?.differences).toHaveLength(20);
        expect(warnings.exampleMismatches?.[0]?.more).toBe(5);
    });

    it('says what is wrong in a schema that is none, with its pointer', async () => {
        const wrong = JSON.stringify({ type: 'objetc' });
        const warnings = await warningsOf({
            schema: wrong,
            bodySchema: wrong,
            examples: [example({ schema: wrong, body: '{}' })],
        });

        expect(warnings.schemaErrors?.map(({ at }) => at)).toEqual([
            '/bodySchema',
            '/schema',
            '/examples/ok/schema',
        ]);
        expect(warnings.schemaErrors?.[0]?.error).toContain('#/type');
        expect(warnings.schemaErrors?.[0]?.error).toContain('objetc');
        expect(warnings.exampleMismatches).toBeUndefined();
    });

    it.each([
        ['a schema with a variable', { schema: '{"type": {{kind}}}', body: '{}' }],
        ['a body with a variable', { schema: ORDER, body: '{"status": "{{state}}"}' }],
        ['an example with no body', { schema: ORDER, body: '  ' }],
        ['an example with no schema', { body: '{"id":"x"}' }],
    ])('judges nothing of %s', async (_, fields) => {
        await expect(warningsOf({ examples: [example(fields)] })).resolves.toEqual({});
    });

    it('judges nothing of what has no examples', async () => {
        await expect(warningsOf({ name: 'Orders' })).resolves.toEqual({});
    });

    it('names each pattern it saved but will not check, and the field it left unchecked', async () => {
        const pattern = '^(?=.)([a-z]+-?){1,40}$';
        const schema = JSON.stringify({ properties: { slug: { type: 'string', pattern } } });
        const warnings = await warningsOf({
            bodySchema: schema,
            examples: [example({ schema })],
        });

        expect(warnings.uncheckedPatterns).toEqual([
            { at: '/bodySchema', field: '/slug', pattern },
            { at: '/examples/ok/schema', field: '/slug', pattern },
        ]);
    });
});

/** The rules of `written-query`, asked through the write that calls it. */
describe('what a write says of the shared responses it calls', () => {
    let root: string;

    beforeEach(async () => {
        root = await mkdtemp(join(tmpdir(), 'mandor-written-'));
        await createResponses(root, 'shop', [{ name: 'NotFound', status: '404' }]);
    });

    afterEach(async () => {
        await rm(root, { recursive: true, maxRetries: 10, force: true });
    });

    function calling(...names: string[]) {
        const body = { examples: names.map((name) => ({ $ref: name })) };

        return writtenWarnings({ kind: 'request', body }, { root, workspaceId: 'shop' });
    }

    it('names the ones the workspace does not have, and nothing of the ones it has', async () => {
        await expect(calling('NotFound')).resolves.toEqual({});
        await expect(calling('NotFound', 'Gone')).resolves.toEqual({
            missingResponses: [{ at: '/examples/Gone', name: 'Gone' }],
        });
    });
});

describe('what a write says of a query of GraphQL', () => {
    const SDL = 'type Query { user(id: ID!): User }\ntype User { name: String }\n';

    let root: string;
    let saved: string;

    beforeEach(async () => {
        root = await mkdtemp(join(tmpdir(), 'mandor-written-'));
        ({ id: saved } = await writeSavedGraphqlSchema(root, 'shop', { name: 'API', sdl: SDL }));
    });

    afterEach(async () => {
        await rm(root, { recursive: true, maxRetries: 10, force: true });
    });

    function written(query: string, schema = saved) {
        const body = { schema, graphql: { query } };

        return writtenWarnings(
            { kind: GRAPHQL_REQUEST_ITEM_KIND, body },
            { root, workspaceId: 'shop' },
        );
    }

    it('says nothing of the query of a request that names no saved schema', async () => {
        await expect(written('{ nothing }', '')).resolves.toEqual({});
    });

    it('names what its saved schema refuses, by line and column', async () => {
        const warnings = await written('query {\n  user(id: 1) { nombre }\n}');

        expect(warnings.queryErrors).toEqual([
            { line: 2, column: 17, error: expect.stringContaining('nombre') as string },
        ]);
        expect(warnings.schemaErrors).toBeUndefined();
    });

    it('counts the column of a query of one line from its start', async () => {
        await expect(written('{ nope }')).resolves.toMatchObject({
            queryErrors: [{ line: 1, column: 3 }],
        });
    });

    it.each([
        ['a query it accepts', 'query { user(id: 1) { name } }'],
        ['a query with a variable to fill', 'query { {{field}} }'],
    ])('says nothing of %s', async (_name, query) => {
        await expect(written(query)).resolves.toEqual({});
    });

    it('says nothing of a schema nobody saved', async () => {
        await expect(written('query { nope }', 'gone')).resolves.toEqual({});
    });
});

describe('schemas written on their own, such as those of models', () => {
    it('says of each why it is no schema or which model is not there', async () => {
        const written = [
            { name: 'Bad', schema: '{"type": "nope"}' },
            { name: 'Call', schema: '{"$ref": "Order"}' },
            { name: 'Later', schema: '{{shape}}' },
        ];

        const empty = { root: tmpdir(), workspaceId: 'w1' };

        await expect(writtenSchemaWarnings(empty, written)).resolves.toEqual({
            schemaErrors: [{ at: '/Bad/schema', error: expect.any(String) as string }],
            missingModels: [{ at: '/Call/schema', name: 'Order' }],
        });
    });
});

describe('the models an item calls', () => {
    it('are told once each, from its body and its examples', () => {
        const order = '{"$ref": "Order"}';
        const examples = [
            example({ schema: '{"items": {"$ref": "Line"}}' }),
            example({ schema: order }),
        ];

        expect(modelsCalledBy({ kind: 'request', body: { bodySchema: order, examples } })).toEqual([
            'Line',
            'Order',
        ]);
        expect(modelsCalledBy({ kind: 'request', body: {} })).toEqual([]);
    });
});
