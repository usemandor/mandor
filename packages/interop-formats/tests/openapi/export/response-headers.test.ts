import { describe, expect, it } from 'vitest';

import { recordAt } from '../../../src/openapi/document/node-access.js';
import { headersOfResponse } from '../../../src/openapi/export/response-headers.js';
import { documentAnswering, exampleOf, responsesIn, roundTripped } from '../support/answered.js';
import { errorsOf } from '../support/strictly-valid.js';

const TEXT = { type: 'string' };

describe('the headers of an example in an OpenAPI document', () => {
    it('are the headers of its response, each with what it said, and never Content-Type', async () => {
        const document = documentAnswering(
            exampleOf({
                headers: [
                    ['Content-Type', 'application/json'],
                    ['X-Total', '12'],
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
                    ['X-Page', '1'],
                    ['X-Total', '9'],
                ],
            }),
            exampleOf({
                name: 'two',
                headers: [
                    ['x-page', '2'],
                    ['X-Total', '9'],
                    ['X-Extra', 'a'],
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

    it('come back to the example each one was of', async () => {
        const first = documentAnswering(
            exampleOf({ name: 'one', headers: [['X-Page', '1']] }),
            exampleOf({
                name: 'two',
                headers: [
                    ['X-Page', '2'],
                    ['X-Extra', 'a'],
                ],
            }),
        );
        const { examples, again } = await roundTripped(first);

        expect(examples.map(({ name, headers }) => ({ name, headers }))).toEqual([
            { name: 'one', headers: [['X-Page', '1']] },
            {
                name: 'two',
                headers: [
                    ['X-Page', '2'],
                    ['X-Extra', 'a'],
                ],
            },
        ]);
        expect(responsesIn(again)).toEqual(responsesIn(first));
    });

    it('keep each cookie a response sets apart, as a list', async () => {
        const cookies: [string, string][] = [
            ['Set-Cookie', 'a=1; Path=/'],
            ['Set-Cookie', 'b=2; Secure'],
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

        expect(examples[0]?.headers).toEqual([['Vary', 'Accept, Origin']]);
    });

    it('put together a name an answer repeats', () => {
        const headers = headersOfResponse([
            {
                response: exampleOf({
                    headers: [
                        ['Vary', 'Accept'],
                        ['Vary', 'Origin'],
                    ],
                }),
                label: 'x',
            },
        ]);

        expect(headers).toEqual({ Vary: { schema: TEXT, example: 'Accept, Origin' } });
    });

    it('are declared with no example when no answer says their value', () => {
        const unsaid = exampleOf({ headers: [['X-Unshown', '']] });

        expect(headersOfResponse([{ response: unsaid, label: 'x' }])).toEqual({
            'X-Unshown': { schema: TEXT },
        });
    });

    it('are none for answers that name no header but their type', () => {
        const only = exampleOf({
            headers: [
                ['content-type', 'text/plain'],
                ['', 'typed by half'],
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
            ['X-Rate', '5'],
            ['X-Unshown', ''],
        ]);
    });
});

describe('the headers of one transmission', () => {
    it('are no headers of the response, however they are written', async () => {
        const document = documentAnswering(
            exampleOf({
                headers: [
                    ['Date', 'Sat, 26 Dec 2026 10:00:00 GMT'],
                    ['connection', 'keep-alive'],
                    ['Keep-Alive', 'timeout=5'],
                    ['Transfer-Encoding', 'chunked'],
                    ['CONTENT-LENGTH', '8'],
                    ['Content-Encoding', 'gzip'],
                    ['ETag', 'W/"1"'],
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
        const document = documentAnswering(exampleOf({ headers: [['Date', 'now']] }));

        expect(recordAt(responsesIn(document), '200')).not.toHaveProperty('headers');
    });
});
