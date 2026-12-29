import type { ResponseHeader } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { recordAt } from '@mandor/interop-core';
import { headersOfResponse } from '../../../src/openapi/export/response-headers.js';
import { documentAnswering, exampleOf, responsesIn, roundTripped } from '../support/answered.js';
import { errorsOf } from '../support/strictly-valid.js';

const TEXT = { type: 'string' };

describe('the headers of an example in an OpenAPI document', () => {
    it('are the headers of its response, each with what it said, and never Content-Type', async () => {
        const document = documentAnswering(
            exampleOf({
                headers: [
                    { name: 'Content-Type', value: 'application/json' },
                    { name: 'X-Total', value: '12' },
                ],
            }),
        );

        expect(responsesIn(document)).toMatchObject({
            '200': { headers: { 'X-Total': { schema: TEXT, example: '12' } } },
        });
        expect(JSON.stringify(responsesIn(document))).not.toContain('Content-Type":{');
        await expect(errorsOf(document)).resolves.toEqual([]);
    });

    it('join the examples of one code, and name each value they do not share', async () => {
        const document = documentAnswering(
            exampleOf({
                name: 'one',
                headers: [
                    { name: 'X-Page', value: '1' },
                    { name: 'X-Total', value: '9' },
                ],
            }),
            exampleOf({
                name: 'two',
                headers: [
                    { name: 'x-page', value: '2' },
                    { name: 'X-Total', value: '9' },
                    { name: 'X-Extra', value: 'a' },
                ],
            }),
        );

        expect(responsesIn(document)).toMatchObject({
            '200': {
                headers: {
                    'X-Page': {
                        schema: TEXT,
                        examples: { one: { value: '1' }, two: { value: '2' } },
                    },
                    'X-Total': { schema: TEXT, example: '9' },
                    'X-Extra': { schema: TEXT, examples: { two: { value: 'a' } } },
                },
            },
        });
        await expect(errorsOf(document)).resolves.toEqual([]);
    });

    it('keep the first words any answer gives them, empty ones counting as none', () => {
        const worded = (name: string, total: string, page: string) =>
            exampleOf({
                name,
                headers: [
                    { name: 'X-Total', value: '1', description: total },
                    { name: 'X-Page', value: '1', description: page },
                ],
            });
        const document = documentAnswering(
            worded('one', 'How many.', ''),
            worded('two', 'Another count.', 'Which one.'),
        );

        expect(responsesIn(document)).toMatchObject({
            '200': {
                headers: {
                    'X-Total': { description: 'How many.' },
                    'X-Page': { description: 'Which one.' },
                },
            },
        });
    });

    it('come back to the example each one was of', async () => {
        const first = documentAnswering(
            exampleOf({ name: 'one', headers: [{ name: 'X-Page', value: '1' }] }),
            exampleOf({
                name: 'two',
                headers: [
                    { name: 'X-Page', value: '2' },
                    { name: 'X-Extra', value: 'a' },
                ],
            }),
        );
        const { examples, again } = await roundTripped(first);

        expect(examples.map(({ name, headers }) => ({ name, headers }))).toEqual([
            { name: 'one', headers: [{ name: 'X-Page', value: '1' }] },
            {
                name: 'two',
                headers: [
                    { name: 'X-Page', value: '2' },
                    { name: 'X-Extra', value: 'a' },
                ],
            },
        ]);
        expect(responsesIn(again)).toEqual(responsesIn(first));
    });

    it('keep each cookie a response sets apart, as a list', async () => {
        const cookies: ResponseHeader[] = [
            { name: 'Set-Cookie', value: 'a=1; Path=/' },
            { name: 'Set-Cookie', value: 'b=2; Secure' },
        ];
        const first = documentAnswering(exampleOf({ headers: cookies }));
        const { examples, again } = await roundTripped(first);

        expect(responsesIn(first)).toMatchObject({
            '200': {
                headers: {
                    'Set-Cookie': {
                        schema: { type: 'array', items: TEXT },
                        example: ['a=1; Path=/', 'b=2; Secure'],
                    },
                },
            },
        });
        await expect(errorsOf(first)).resolves.toEqual([]);
        expect(examples[0]?.headers).toEqual(cookies);
        expect(responsesIn(again)).toEqual(responsesIn(first));
    });

    it('join a list another document shows for any other header', async () => {
        const { examples, again } = await roundTripped({
            openapi: '3.1.0',
            info: { title: 't', version: '1' },
            paths: {
                '/pets': {
                    get: {
                        responses: {
                            '200': {
                                description: 'OK',
                                headers: {
                                    Vary: {
                                        schema: { type: 'array', items: TEXT },
                                        example: ['Accept', 'Origin'],
                                    },
                                },
                            },
                        },
                    },
                },
            },
        });

        expect(examples[0]?.headers).toEqual([
            {
                name: 'Vary',
                value: 'Accept, Origin',
                schema: JSON.stringify({ type: 'array', items: TEXT }, null, 2),
            },
        ]);
        expect(responsesIn(again)).toMatchObject({
            '200': { headers: { Vary: { example: ['Accept', 'Origin'] } } },
        });
    });

    it('put together a name an answer repeats', () => {
        const headers = headersOfResponse([
            {
                response: exampleOf({
                    headers: [
                        { name: 'Vary', value: 'Accept' },
                        { name: 'Vary', value: 'Origin' },
                    ],
                }),
                label: 'x',
            },
        ]);

        expect(headers).toEqual({ Vary: { schema: TEXT, example: 'Accept, Origin' } });
    });

    it('are declared with no example when no answer says their value', () => {
        const unsaid = exampleOf({ headers: [{ name: 'X-Unshown', value: '' }] });

        expect(headersOfResponse([{ response: unsaid, label: 'x' }])).toEqual({
            'X-Unshown': { schema: TEXT },
        });
    });

    it('are none for answers that name no header but their type', () => {
        const only = exampleOf({
            headers: [
                { name: 'content-type', value: 'text/plain' },
                { name: '', value: 'typed by half' },
            ],
        });

        expect(headersOfResponse([{ response: only, label: 'x' }])).toBeUndefined();
    });

    it('are read from a document somebody else wrote, with no value when it shows none', async () => {
        const { examples } = await roundTripped({
            openapi: '3.1.0',
            info: { title: 't', version: '1' },
            paths: {
                '/pets': {
                    get: {
                        responses: {
                            '200': {
                                description: 'OK',
                                headers: {
                                    'X-Rate': { schema: { type: 'integer' }, example: 5 },
                                    'X-Unshown': { schema: TEXT },
                                    'Content-Type': { schema: TEXT, example: 'a/b' },
                                },
                                content: { 'application/json': { example: { id: 1 } } },
                            },
                        },
                    },
                },
            },
        });

        expect(examples[0]?.headers).toEqual([
            { name: 'X-Rate', value: '5', schema: JSON.stringify({ type: 'integer' }, null, 2) },
            { name: 'X-Unshown', value: '' },
        ]);
    });
});

describe('the headers of one transmission', () => {
    it('are no headers of the response, however they are written', async () => {
        const document = documentAnswering(
            exampleOf({
                headers: [
                    { name: 'Date', value: 'Sat, 26 Dec 2026 10:00:00 GMT' },
                    { name: 'connection', value: 'keep-alive' },
                    { name: 'Keep-Alive', value: 'timeout=5' },
                    { name: 'Transfer-Encoding', value: 'chunked' },
                    { name: 'CONTENT-LENGTH', value: '8' },
                    { name: 'Content-Encoding', value: 'gzip' },
                    { name: 'ETag', value: 'W/"1"' },
                ],
            }),
        );

        expect(responsesIn(document)).toMatchObject({ '200': { headers: { ETag: {} } } });
        expect(Object.keys(recordAt(recordAt(responsesIn(document), '200'), 'headers'))).toEqual([
            'ETag',
        ]);
        await expect(errorsOf(document)).resolves.toEqual([]);
    });

    it('leave the response without headers when it has no other', () => {
        const document = documentAnswering(
            exampleOf({ headers: [{ name: 'Date', value: 'now' }] }),
        );

        expect(recordAt(responsesIn(document), '200')).not.toHaveProperty('headers');
    });
});
