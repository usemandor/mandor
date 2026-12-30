// `response-contract.ts`, where a pattern of a schema is one no engine is trusted with.
import { describe, expect, it } from 'vitest';

import { responseContract } from '../../src/request/response-contract.js';
import { textContract } from '../../src/request/schema-verdict.js';
import { answered, example, item } from './support/contract-fixture.js';

/** It backtracks, and the linear engine reads no look ahead: no engine is trusted with it. */
const LEFT_OUT = '^(?=.)([a-z]+-?){1,40}$';

describe('what a contract did not check', () => {
    /** A pattern no engine reads is not met by being skipped: the verdict names it. */
    it('says it did not check the fields whose patterns it left out, and matches nothing', async () => {
        const schema = JSON.stringify({
            type: 'object',
            properties: { id: { type: 'integer' }, name: { type: 'string', pattern: LEFT_OUT } },
        });
        const contract = await responseContract(
            item([example({ schema })]),
            answered('{"id":1,"name":"Ada"}'),
        );

        expect(contract).toEqual({
            result: 'unchecked',
            example: 'OK',
            note: 'What was checked matches; the patterns listed were not.',
            uncheckedPatterns: [{ field: '/name', pattern: LEFT_OUT }],
        });
    });

    it('differs for what it did check, and still names what it did not', async () => {
        const schema = JSON.stringify({ type: 'string', pattern: LEFT_OUT });
        const contract = await textContract(schema, '1');

        expect(contract.result).toBe('differs');
        expect(contract.uncheckedPatterns).toEqual([
            { field: '(the whole body)', pattern: LEFT_OUT },
        ]);
    });

    it('names the patterns of the request body it did not check', async () => {
        const asked = {
            ...item([example()], 'POST'),
            body: { type: 'json' as const, content: '{"name":"Ada"}' },
            bodySchema: JSON.stringify({ properties: { name: { pattern: LEFT_OUT } } }),
        };
        const sent = {
            method: 'POST',
            url: 'http://localhost/heroes',
            headers: [],
            bytes: new TextEncoder().encode('{"name":"Ada"}'),
        };
        const contract = await responseContract(asked, answered('{"id":1,"name":"Ada"}'), sent);

        expect(contract.sentBody).toEqual({
            differences: [],
            uncheckedPatterns: [{ field: '/name', pattern: LEFT_OUT }],
        });
    });

    it('names the first twenty patterns it did not check and counts the rest', async () => {
        const fields = Array.from({ length: 25 }, (_, index) => `f${String(index)}`);
        const schema = JSON.stringify({
            properties: Object.fromEntries(fields.map((name) => [name, { pattern: LEFT_OUT }])),
        });
        const contract = await textContract(schema, '{}');

        expect(contract.uncheckedPatterns).toHaveLength(20);
        expect(contract.uncheckedMore).toBe(5);
    });

    it('says both that the body is no JSON and that not all of it was checked', async () => {
        const schema = JSON.stringify({ type: 'string', pattern: LEFT_OUT });

        await expect(textContract(schema, 'abc')).resolves.toMatchObject({
            result: 'unchecked',
            note: 'The body is not JSON: it was judged as a string. What was checked matches; the patterns listed were not.',
        });
    });
});
