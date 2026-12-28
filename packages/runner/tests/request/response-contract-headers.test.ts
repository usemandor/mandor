// The judgement of the headers of an answer, `header-contract.ts`.
import { describe, expect, it } from 'vitest';

import type { RequestExample, ResponseHeader } from '@mandor/schema';

import { responseContract } from '../../src/request/response-contract.js';
import { answered, example, item } from './support/contract-fixture.js';

const HERO = '{"id":1,"name":"Ada"}';

function judged(
    fields: Partial<RequestExample>,
    headers: [string, string][],
    text: string | null = HERO,
) {
    return responseContract(item([example(fields)]), answered(text, { headers }));
}

describe('the content type of an answer', () => {
    it('differs from the one the example declares', async () => {
        const contract = await judged({}, [['Content-Type', 'text/plain']]);

        expect(contract).toMatchObject({
            result: 'differs',
            differences: [
                { field: 'Content-Type', expected: 'application/json', got: 'text/plain' },
            ],
        });
    });

    it.each([
        ['ignoring the charset and the case', {}, 'Application/JSON; charset=utf-8'],
        ['under a wildcard', { contentType: 'application/*' }, 'application/json'],
        ['under any', { contentType: '*/*' }, 'text/csv'],
        [
            'read from the header of the example',
            { headers: [{ name: 'content-type', value: 'text/csv' }] },
            'text/csv',
        ],
        ['with no type declared, a JSON one', { contentType: '' }, 'application/problem+json'],
    ] as const)('matches %s', async (_, fields, type) => {
        const contract = await judged(fields as Partial<RequestExample>, [['content-type', type]]);

        expect(contract).toEqual({ result: 'matches', example: 'OK' });
    });

    it('expects a JSON type of an example that declares none and has a JSON shape', async () => {
        const contract = await judged({ contentType: '' }, [['content-type', 'text/html']]);

        expect(contract.differences?.[0]).toEqual({
            field: 'Content-Type',
            expected: 'a JSON type',
            got: 'text/html',
        });
    });

    it('differs when the answer declares none', async () => {
        const contract = await judged({}, []);

        expect(contract.differences?.[0]?.got).toBe('none');
    });

    it('is compared for an example with a body and no schema', async () => {
        const fields = { schema: '', body: HERO };

        await expect(judged(fields, [['content-type', 'text/plain']])).resolves.toMatchObject({
            result: 'differs',
            example: 'OK',
        });
    });

    it.each([
        ['an example that promises no body', { schema: '', body: '' }, 'text/plain', HERO],
        ['an answer with no body', {}, 'text/plain', null],
        [
            'a plain text example that declares no type',
            { contentType: '', schema: '', body: 'ok' },
            'a/b',
            HERO,
        ],
    ])('is not compared for %s', async (_, fields, type, text) => {
        const contract = await judged(fields, [['content-type', type]], text);

        expect(contract.differences?.map(({ field }) => field) ?? []).not.toContain('Content-Type');
    });
});

describe('the headers the example documents', () => {
    const documented: ResponseHeader[] = [
        { name: 'X-Total', value: '3' },
        { name: 'Content-Type', value: 'application/json' },
        { name: 'Date', value: 'today' },
        { name: 'Connection', value: 'keep-alive' },
    ];

    it('names those that did not come, and the result stays', async () => {
        const contract = await judged({ headers: documented }, [
            ['content-type', 'application/json'],
        ]);

        expect(contract).toEqual({
            result: 'matches',
            example: 'OK',
            missingHeaders: ['X-Total'],
        });
    });

    it('says nothing when all came, whatever their value', async () => {
        const contract = await judged({ headers: documented }, [
            ['content-type', 'application/json'],
            ['x-total', '9'],
        ]);

        expect(contract).toEqual({ result: 'matches', example: 'OK' });
    });
});
