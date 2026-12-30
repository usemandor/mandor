import { describe, expect, it } from 'vitest';

import { recordAt } from '@mandor/interop-core';
import { errorsOf } from '../support/strictly-valid.js';
import { requestItem, workspaceOf, writtenDocument } from '../support/workspace-round-trip.js';

function row(key: string, value: string, schema: Record<string, unknown>) {
    return { key, value, enabled: true, schema: JSON.stringify(schema) };
}

function postIn(body: Record<string, unknown>): Record<string, unknown> {
    const document = writtenDocument(workspaceOf([requestItem('One', body)]));

    return recordAt(recordAt(recordAt(document, 'paths'), '/pets'), 'post');
}

const UUID = { type: 'string', format: 'uuid' };

describe('an example that still holds a variable', () => {
    it.each([
        ['a format', UUID],
        ['a pattern', { type: 'string', pattern: '^\\d+$' }],
        ['a list of values', { enum: ['a'] }],
        ['another type', { type: 'integer' }],
    ])('is not written for a parameter with %s', (_name, schema) => {
        const post = postIn({ query: [row('tenant', '{{tenantId}}', schema)] });

        expect(post['parameters']).toEqual([{ name: 'tenant', in: 'query', schema }]);
    });

    it.each([
        ['plain text', { type: 'string' }],
        ['no type', {}],
        ['text or nothing', { type: ['string', 'null'] }],
    ])('stays for a parameter of %s', (_name, schema) => {
        const post = postIn({ query: [row('tenant', '{{tenantId}}', schema)] });

        expect(post['parameters']).toMatchObject([{ example: '{{tenantId}}' }]);
    });

    it('is not written for a body whose schema a variable breaks, at any depth', () => {
        const schema = JSON.stringify({
            type: 'object',
            properties: { ids: { type: 'array', items: { $ref: '#/$defs/Id' } } },
            $defs: { Id: UUID },
        });
        const body = { type: 'json', content: '{"ids":["{{tenantId}}"]}' };
        const post = postIn({ body, bodySchema: schema });

        const content = recordAt(recordAt(post, 'requestBody'), 'content');

        expect(Object.keys(recordAt(content, 'application/json'))).toEqual(['schema']);
    });

    it('is not written for a body that only reads as JSON once resolved', () => {
        const post = postIn({
            body: { type: 'json', content: '{"age": {{age}}}' },
            bodySchema: '{"type":"object"}',
        });

        expect(recordAt(post, 'requestBody')['content']).toEqual({
            'application/json': { schema: { type: 'object' } },
        });
    });

    it('stays in a body whose schema takes it, and in one with no variable', () => {
        const schema = '{"type":"object","properties":{"name":{"type":"string"}}}';
        const post = postIn({
            body: { type: 'json', content: '{"name":"{{name}}","age":3}' },
            bodySchema: schema,
        });

        expect(recordAt(post, 'requestBody')['content']).toMatchObject({
            'application/json': { example: { name: '{{name}}', age: 3 } },
        });
    });

    it('is not written for a response whose schema a variable breaks', async () => {
        const document = writtenDocument(
            workspaceOf([
                requestItem('One', {
                    examples: [
                        {
                            name: '200',
                            status: '200',
                            contentType: 'application/json',
                            body: '"{{tenantId}}"',
                            schema: JSON.stringify(UUID),
                        },
                    ],
                }),
            ]),
        );
        const post = recordAt(recordAt(recordAt(document, 'paths'), '/pets'), 'post');

        expect(recordAt(recordAt(post, 'responses'), '200')['content']).toEqual({
            'application/json': { schema: UUID },
        });
        await expect(errorsOf(document)).resolves.toEqual([]);
    });
});

describe('a variable where the schema brings an example of its own', () => {
    const LISTED = { type: 'string', examples: ['L-1', 'L-2'] };

    it.each([
        ['a list of examples', LISTED],
        ['a single example', { type: 'string', example: 'L-1' }],
        ['a pattern the variable breaks', { ...LISTED, pattern: '^L-' }],
        ['a list with the example on its items', { type: 'array', items: LISTED }],
    ])('writes no example for a parameter with %s', (_name, schema) => {
        const post = postIn({ query: [row('tenant', '{{tenantId}}', schema)] });
        const [parameter] = post['parameters'] as Record<string, unknown>[];

        expect(parameter).toMatchObject({ name: 'tenant', schema });
        expect(parameter).not.toHaveProperty('example');
    });

    it('keeps the value of a parameter that has no variable', () => {
        const post = postIn({ query: [row('tenant', 'L-9', LISTED)] });

        expect(post['parameters']).toMatchObject([{ example: 'L-9' }]);
    });

    it('shows that example in the field of a body, and keeps the other fields', () => {
        const schema = JSON.stringify({
            type: 'object',
            properties: {
                ids: { type: 'array', items: { $ref: '#/$defs/Id' } },
                book: { allOf: [{ type: 'string' }, { examples: ['B-1'] }] },
                note: { type: 'string' },
                count: { type: 'integer' },
            },
            $defs: { Id: { ...UUID, examples: ['7f0c2f0e-0000-4000-8000-000000000000'] } },
        });
        const content = '{"ids":["{{a}}"],"book":"{{b}}","note":"{{c}}","count":3}';
        const post = postIn({ body: { type: 'json', content }, bodySchema: schema });
        const media = recordAt(recordAt(post, 'requestBody'), 'content');

        expect(recordAt(media, 'application/json')['example']).toEqual({
            ids: ['7f0c2f0e-0000-4000-8000-000000000000'],
            book: 'B-1',
            note: '{{c}}',
            count: 3,
        });
    });

    it('shows that example in the field of a saved answer', async () => {
        const schema = { type: 'object', properties: { id: LISTED, age: { type: 'integer' } } };
        const document = writtenDocument(
            workspaceOf([
                requestItem('One', {
                    examples: [
                        {
                            name: '200',
                            status: '200',
                            contentType: 'application/json',
                            body: '{"id":"{{tenantId}}","age":7}',
                            schema: JSON.stringify(schema),
                        },
                    ],
                }),
            ]),
        );
        const post = recordAt(recordAt(recordAt(document, 'paths'), '/pets'), 'post');

        expect(recordAt(recordAt(post, 'responses'), '200')['content']).toEqual({
            'application/json': { schema, example: { id: 'L-1', age: 7 } },
        });
        await expect(errorsOf(document)).resolves.toEqual([]);
    });
});

describe('a variable where only a level above brings an example', () => {
    const fields = { correo: { type: 'string' }, clave: { type: 'string' } };
    const root = { correo: 'a@pets.test', clave: 'x' };
    const content = '{"correo":"mine@pets.test","clave":"{{clave}}"}';

    it.each([
        ['the list at the root', { examples: [root] }],
        ['the single one at the root', { example: root }],
    ])('shows what %s says of the field', (_name, told) => {
        const schema = JSON.stringify({ type: 'object', properties: fields, ...told });
        const post = postIn({ body: { type: 'json', content }, bodySchema: schema });
        const media = recordAt(recordAt(post, 'requestBody'), 'content');

        expect(recordAt(media, 'application/json')['example']).toEqual({
            correo: 'mine@pets.test',
            clave: 'x',
        });
    });
});
