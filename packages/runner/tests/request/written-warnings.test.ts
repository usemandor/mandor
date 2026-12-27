import { describe, expect, it } from 'vitest';

import { writtenWarnings } from '../../src/request/written-warnings.js';

const ORDER = JSON.stringify({
    type: 'object',
    required: ['status'],
    properties: { id: { type: 'integer' }, status: { type: 'string' } },
});

function example(fields: object) {
    return { name: 'ok', status: '200', contentType: 'application/json', body: '', ...fields };
}

describe('what a write says of what it wrote', () => {
    it('says nothing when the schemas read and the examples meet them', async () => {
        const examples = [example({ schema: ORDER, body: '{"status":"paid"}' })];

        await expect(writtenWarnings({ bodySchema: ORDER, examples })).resolves.toEqual({});
    });

    it('names the example that does not meet its schema, and where', async () => {
        const examples = [example({ schema: ORDER, body: '{"id":5}' })];
        const warnings = await writtenWarnings({ examples });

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
        const warnings = await writtenWarnings({ examples: [example({ schema: numbers, body })] });

        expect(warnings.exampleMismatches?.[0]?.differences).toHaveLength(20);
        expect(warnings.exampleMismatches?.[0]?.more).toBe(5);
    });

    it('says what is wrong in a schema that is none, with its pointer', async () => {
        const wrong = JSON.stringify({ type: 'objetc' });
        const warnings = await writtenWarnings({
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
        await expect(writtenWarnings({ examples: [example(fields)] })).resolves.toEqual({});
    });

    it('judges nothing of what has no examples', async () => {
        await expect(writtenWarnings({ name: 'Orders' })).resolves.toEqual({});
    });
});
