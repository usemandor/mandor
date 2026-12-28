import { describe, expect, it } from 'vitest';

import { type CollectionItem, type HttpSend, parseRequestItem } from '@mandor/schema';

import { requestBodyOf } from '../../src/workspace/body-of-request.js';

function requestItem(body: Record<string, unknown> = {}): CollectionItem {
    return {
        kind: 'request',
        name: 'listaMascotas',
        tags: [],
        body: {
            method: 'GET',
            url: '{{baseUrl}}/pets',
            query: [],
            headers: [],
            pathParams: [],
            body: { type: 'none' },
            examples: [],
            settings: {
                timeoutMs: 30_000,
                followRedirects: true,
                maxRedirects: 5,
                validateTls: true,
            },
            ...body,
        },
    };
}

function bodyOf(
    requestBody: Record<string, unknown>,
    extra: Record<string, unknown> = {},
): ReturnType<typeof requestBodyOf> {
    return requestBodyOf(parseRequestItem(requestItem({ body: requestBody, ...extra })));
}

describe('the body of a request as the content the document speaks', () => {
    it.each([
        ['json', { type: 'json', content: '{"name": 1}' }, 'application/json', '{\n  "name": 1\n}'],
        ['text', { type: 'text', content: 'hola' }, 'text/plain', 'hola'],
        ['xml', { type: 'xml', content: '<a/>' }, 'application/xml', '<a/>'],
        [
            'urlencoded',
            { type: 'urlencoded', fields: [{ key: 'a', value: '1', enabled: true }] },
            'application/x-www-form-urlencoded',
            '{\n  "a": "1"\n}',
        ],
        [
            'form',
            {
                type: 'form',
                fields: [
                    { key: 'a', value: '1', enabled: true, kind: 'text' },
                    { key: 'doc', value: 'docs/a.pdf', enabled: true, kind: 'file' },
                ],
            },
            'multipart/form-data',
            '{\n  "a": "1",\n  "doc": "docs/a.pdf"\n}',
        ],
        ['binary', { type: 'binary', file: 'a.bin' }, 'application/octet-stream', ''],
    ] as const)(
        'writes a %s body as the content its type speaks',
        (_type, body, contentType, value) => {
            expect(bodyOf(body)).toMatchObject({ contentType, value, required: true });
        },
    );

    it('keeps a body optional when the request says so', () => {
        const body = { type: 'json', content: '{}' };

        expect(bodyOf(body, { bodyRequired: false })?.required).toBe(false);
    });

    it('writes the operation of a GraphQL request as the JSON it leaves as', () => {
        const base = parseRequestItem(requestItem());
        const graphql: HttpSend = {
            ...base,
            method: 'POST',
            body: {
                type: 'graphql',
                query: 'query { pets }',
                variables: '{"x": 1}',
                operationName: 'pets',
            },
        };

        expect(requestBodyOf(graphql)).toMatchObject({
            contentType: 'application/json',
            value: '{\n  "query": "query { pets }",\n  "variables": {\n    "x": 1\n  },\n  "operationName": "pets"\n}',
            required: true,
        });
    });

    it('normalizes a json body that parses and keeps the rest as written', () => {
        expect(bodyOf({ type: 'json', content: '{"a":1}' })?.value).toBe('{\n  "a": 1\n}');
        expect(bodyOf({ type: 'json', content: 'sin json' })?.value).toBe('sin json');
        expect(bodyOf({ type: 'json', content: '"texto"' })?.value).toBe('"texto"');
    });

    it('carries the schema of the body when the request keeps one that is JSON', () => {
        expect(
            bodyOf({ type: 'json', content: '{}' }, { bodySchema: '{"type":"object"}' })?.schema,
        ).toBe('{"type":"object"}');
        expect(
            bodyOf({ type: 'json', content: '{}' }, { bodySchema: '{no}' })?.schema,
        ).toBeUndefined();
        expect(bodyOf({ type: 'json', content: '{}' })?.schema).toBeUndefined();
    });

    it('says nothing of a body the request does not have', () => {
        expect(bodyOf({ type: 'none' })).toBeUndefined();
    });
});

describe('the variables of a query that are JSON only once resolved', () => {
    it('stay as written rather than leave empty', () => {
        const written = requestBodyOf({
            name: 'Q',
            method: 'POST',
            url: '/graphql',
            query: [],
            headers: [],
            pathParams: [],
            body: { type: 'graphql', query: '{a}', variables: '{"n": {{n}}}' },
            examples: [],
            settings: {},
        });

        expect(JSON.parse(written?.value ?? '')).toEqual({
            query: '{a}',
            variables: '{"n": {{n}}}',
        });
    });
});

describe('the numbers of a body with more digits than a double keeps', () => {
    it.each([
        ['{"id":12345678901234567890}', '{\n  "id": 12345678901234567890\n}'],
        ['[1e400]', '[\n  1e400\n]'],
    ])('are written as they were, from %s', (content, value) => {
        expect(bodyOf({ type: 'json', content })?.value).toBe(value);
    });

    it('are written as they were in the variables of a GraphQL operation', () => {
        const graphql: HttpSend = {
            ...parseRequestItem(requestItem()),
            method: 'POST',
            body: { type: 'graphql', query: '{a}', variables: '{"n":12345678901234567890}' },
        };

        expect(requestBodyOf(graphql)?.value).toContain('"n": 12345678901234567890');
    });
});
