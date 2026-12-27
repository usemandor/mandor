import { describe, expect, it } from 'vitest';

import { recordAt } from '../../../src/openapi/document/node-access.js';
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
