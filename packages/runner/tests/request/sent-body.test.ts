// `sent-body.ts`, over the body `judged-body.ts` reads for both sides of a send.
import { describe, expect, it } from 'vitest';

import type { RequestBody } from '@mandor/schema';

import { sentBodyContract } from '../../src/request/sent-body.js';
import type { SentRequest } from '../../src/request/send-event.js';
import { item } from './support/contract-fixture.js';

const ORDER = JSON.stringify({
    type: 'object',
    required: ['sku'],
    properties: {
        sku: { type: 'string' },
        units: { type: 'integer' },
        gift: { type: 'boolean' },
        tags: { type: 'array', items: { type: 'integer' } },
    },
});

function sent(text: string | undefined, type = 'application/json'): SentRequest {
    return {
        method: 'POST',
        url: 'http://localhost/orders',
        headers: [['content-type', type]],
        bytes: text === undefined ? undefined : new TextEncoder().encode(text),
    };
}

function request(type: RequestBody['type'], bodySchema = ORDER) {
    const body = (
        type === 'urlencoded' || type === 'form' ? { type, fields: [] } : { type, content: '' }
    ) as RequestBody;

    return { ...item([]), body, bodySchema };
}

describe('the body that left against the shape its request declares', () => {
    it('names the field that is missing', async () => {
        const verdict = await sentBodyContract(request('json'), sent('{"x":1}'));

        expect(verdict?.differences).toEqual([
            expect.objectContaining({ field: '/sku', got: 'missing' }),
        ]);
    });

    it('says nothing of a body that meets it', async () => {
        await expect(
            sentBodyContract(request('json'), sent('{"sku":"tea"}')),
        ).resolves.toBeUndefined();
    });

    it('reads the texts of a form as the types the schema asks', async () => {
        const fields = 'sku=tea&units=2&gift=true&tags=4';
        const form = sent(fields, 'application/x-www-form-urlencoded');

        await expect(sentBodyContract(request('urlencoded'), form)).resolves.toBeUndefined();
    });

    it('names a form field that no type reads', async () => {
        const form = sent('sku=tea&units=two', 'application/x-www-form-urlencoded');
        const verdict = await sentBodyContract(request('urlencoded'), form);

        expect(verdict?.differences.map(({ field }) => field)).toEqual(['/units']);
    });

    it.each([
        ['a field that is missing', ORDER, 'units=2', '/sku'],
        ['a shape no form has', '{"type":"array"}', 'sku=tea', '(the whole body)'],
    ])('names %s in a form, with no text to read as another type', async (_, shape, text, at) => {
        const form = sent(text, 'application/x-www-form-urlencoded');
        const verdict = await sentBodyContract(request('urlencoded', shape), form);

        expect(verdict?.differences.map(({ field }) => field)).toEqual([at]);
    });

    it('reads a multipart form, a file by its name', async () => {
        const line = (name: string, value: string, extra = '') =>
            `--x\r\nContent-Disposition: form-data; name="${name}"${extra}\r\n\r\n${value}\r\n`;
        const bytes = `${line('sku', 'a.bin', '; filename="a.bin"')}${line('tags', '1')}${line('tags', '2')}--x--\r\n`;
        const form = sent(bytes, 'multipart/form-data; boundary=x');

        await expect(sentBodyContract(request('form'), form)).resolves.toBeUndefined();
    });

    it.each([
        ['no request left', request('json'), undefined],
        ['nothing was sent', request('json'), sent(undefined)],
        ['the body is no JSON and no form', request('xml'), sent('<a/>')],
        ['the schema is none', request('json', '{"type":"objetc"}'), sent('{}')],
        ['the schema waits for a variable', request('json', '{{shape}}'), sent('{}')],
        ['there is no schema', request('json', ''), sent('{}')],
        ['no schema was ever written', { ...request('json'), bodySchema: undefined }, sent('{}')],
        ['the form cannot be read', request('form'), sent('nothing', 'multipart/form-data')],
        ['the form says no type', request('form'), { ...sent('sku=tea'), headers: [] }],
        ['the body nests too deep', request('json'), sent('['.repeat(3000))],
    ])('judges nothing when %s', async (_, asked, left) => {
        await expect(sentBodyContract(asked, left)).resolves.toBeUndefined();
    });

    it('judges nothing of a GraphQL request, which declares no shape', async () => {
        const graphql = { name: 'Hero', kind: 'graphql' };

        await expect(sentBodyContract(graphql as never, sent('{}'))).resolves.toBeUndefined();
    });
});
