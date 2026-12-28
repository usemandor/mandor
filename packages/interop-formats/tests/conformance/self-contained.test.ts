// The schema a request, a response or a parameter keeps calls the models kept beside it by name,
// and with them it resolves; `selfContained` writes out one that resolves on its own.

import { compileSchema, loadSchemaChecker, resolvedSchema, validateValue } from '@mandor/validate';
import { beforeAll, describe, expect, it } from 'vitest';

import { documentToInterop } from '../../src/openapi/import/document-to-interop.js';
import { selfContained } from '@mandor/interop-core';
import { layeredDocument } from '../openapi/support/layered-document.js';

function cite(name: string): { $ref: string } {
    return { $ref: `#/components/schemas/${name}` };
}

const NODE = {
    type: 'object',
    required: ['label'],
    properties: { label: { type: 'string' }, next: cite('Node') },
};

/** A model with definitions of its own, one of them named as the model it cites. */
const WRAPPER = {
    type: 'object',
    $defs: { Node: { type: 'integer' } },
    properties: {
        first: cite('Node'),
        count: { $ref: '#/components/schemas/Wrapper/$defs/Node' },
    },
};

const content = { 'application/json': { schema: cite('Wrapper') } };

const DOCUMENT = JSON.stringify({
    openapi: '3.1.0',
    info: { title: 'Trees', version: '1' },
    paths: {
        '/trees': {
            post: {
                parameters: [
                    {
                        name: 'like',
                        in: 'query',
                        content: { 'application/json': { schema: cite('Node') } },
                    },
                ],
                requestBody: { content },
                responses: { 200: { description: 'ok', content } },
            },
        },
    },
    components: { schemas: { Wrapper: WRAPPER, Node: NODE } },
});

beforeAll(async () => {
    await loadSchemaChecker();
});

/** What the checker of the app says of a value: the places it refuses. */
function refusedAt(schema: string | undefined, value: unknown): string[] | undefined {
    const compiled = compileSchema(schema ?? '');

    return compiled.ok
        ? validateValue(compiled.schema, value)?.map((issue) => issue.path)
        : undefined;
}

/** The schemas an import keeps, each with the models it calls within reach. */
async function keptSchemas(text: string): Promise<(string | undefined)[]> {
    const { operations, models = [] } = await documentToInterop(text);
    const named = new Map(models.map(({ name, schema }) => [name, schema]));
    const [operation] = operations;

    const http = operation?.http;

    return [http?.requestBody, http?.responses[0], http?.parameters[0]]
        .map((holder) => holder?.schema)
        .map((schema) => (schema === undefined ? undefined : resolvedSchema(schema, named).text));
}

const GOOD = { first: { label: 'a', next: { label: 'b' } }, count: 1 };
const BAD = { first: { label: 'a', next: { label: 2 } }, count: 1 };

describe('the schema kept of a model that holds itself', () => {
    it('resolves with its models in the body and the answer, beside a definition of its name', async () => {
        const [body, answer] = await keptSchemas(DOCUMENT);

        for (const schema of [body, answer]) {
            expect(schema).not.toContain('#/components/');
            expect(refusedAt(schema, GOOD)).toEqual([]);
            expect(refusedAt(schema, BAD)).not.toEqual([]);
        }
    });

    it('resolves with its models in a parameter', async () => {
        const [, , parameter] = await keptSchemas(DOCUMENT);

        expect(refusedAt(parameter, BAD.first)).not.toEqual([]);
        expect(refusedAt(parameter, GOOD.first)).toEqual([]);
    });

    it('takes each model too large to write out once', async () => {
        const layers = JSON.parse(layeredDocument(23)) as Record<string, never>;
        const text = JSON.stringify({ ...layers, openapi: '3.1.0' }).replace(
            '"Layer0":{',
            '"Layer0":{"$defs":{"Own":{"type":"string"}},',
        );
        const [body] = await keptSchemas(text);
        let wrong: unknown = { id: 1 };

        for (let layer = 1; layer < 23; layer += 1) {
            wrong = { left: wrong };
        }

        expect(body?.length).toBeLessThan(500_000);
        expect(body).not.toContain('#/components/');
        expect(refusedAt(body, wrong)).not.toEqual([]);
    });

    it('leaves a schema that already resolves as it is', () => {
        const schema = { $defs: { A: { type: 'string' } }, items: { $ref: '#/$defs/A' } };

        expect(selfContained(schema, {})).toBe(schema);
    });
});
