import { describe, expect, it } from 'vitest';

import { responsesOf } from '../../../src/openapi/import/map-responses.js';

const NO_DOCUMENT = {};

describe('the responses an operation shows', () => {
    it('keeps a lone example under the status, as text', () => {
        const responses = responsesOf(
            { responses: { '200': { content: { 'application/json': { example: { id: 1 } } } } } },
            NO_DOCUMENT,
        );

        expect(responses).toEqual([
            {
                name: '200',
                status: '200',
                contentType: 'application/json',
                body: '{\n  "id": 1\n}',
            },
        ]);
    });

    it('keeps no description that only joins the names of its examples', () => {
        const examples = { one: { value: 1 }, two: { value: 2 } };
        const content = { 'application/json': { examples } };
        const described = (description: string) =>
            responsesOf({ responses: { '200': { description, content } } }, NO_DOCUMENT);

        expect(described('one; two')[0]).not.toHaveProperty('responseDescription');
        expect(described('Lo que hay')[0]).toHaveProperty('responseDescription', 'Lo que hay');
    });

    it('keeps one for each type it offers, shown or made up', () => {
        const content = {
            'application/json': { example: { id: 1 } },
            'text/csv': { schema: { type: 'string' } },
        };
        const responses = responsesOf({ responses: { '200': { content } } }, NO_DOCUMENT);

        expect(responses.map(({ name, contentType }) => [name, contentType])).toEqual([
            ['200', 'application/json'],
            ['200', 'text/csv'],
        ]);
    });

    it('keeps one per named example, under the name the document gave it', () => {
        const responses = responsesOf(
            {
                responses: {
                    '200': {
                        content: {
                            'application/json': {
                                examples: {
                                    one: { value: [1] },
                                    many: { value: [1, 2] },
                                    empty: {},
                                },
                            },
                        },
                    },
                },
            },
            NO_DOCUMENT,
        );

        expect(responses.map((response) => response.name)).toEqual(['one', 'many']);
    });

    it('goes through every status and every type, and invents nothing without a schema', () => {
        const responses = responsesOf(
            {
                responses: {
                    '200': {
                        content: {
                            'application/json': { example: 'a' },
                            'text/plain': { example: 'b' },
                            'application/xml': {},
                        },
                    },
                    '404': { description: 'no body' },
                    default: { content: { 'text/plain': { example: 'c' } } },
                },
            },
            NO_DOCUMENT,
        );

        expect(responses.map((response) => `${response.status} ${response.contentType}`)).toEqual([
            '200 application/json',
            '200 text/plain',
            '404 ',
            ' text/plain',
        ]);
    });

    it('brings what answers under default with no status, named by its key when unnamed', () => {
        const responses = responsesOf(
            {
                responses: {
                    default: {
                        content: {
                            'text/plain': { example: 'a' },
                            'application/json': { schema: { type: 'string' } },
                        },
                    },
                },
            },
            NO_DOCUMENT,
        );

        expect(responses.map(({ name, status }) => [name, status])).toEqual([
            ['default', ''],
            ['default', ''],
        ]);
    });

    it('is empty when the operation shows none', () => {
        expect(responsesOf({}, NO_DOCUMENT)).toEqual([]);
    });
});

describe('the schema each example answers to', () => {
    it('gives each example the schema of its media type, as JSON text', () => {
        const responses = responsesOf(
            {
                responses: {
                    '201': {
                        content: {
                            'text/plain': { example: 'hecho' },
                            'application/json': { schema: { type: 'object' }, example: {} },
                        },
                    },
                    '400': { content: { 'application/json': { schema: 'no', example: 1 } } },
                    '404': { content: { 'application/json': { schema: {}, example: 2 } } },
                },
            },
            NO_DOCUMENT,
        );

        expect(responses.map((response) => response.schema)).toEqual([
            undefined,
            '{\n  "type": "object"\n}',
            undefined,
            undefined,
        ]);
    });

    it('gives a header the schema the document declares when none of its writing is kept', () => {
        const headers = { 'X-Total': { schema: { type: 'integer' }, example: 3 } };
        const [shown] = responsesOf({ responses: { '200': { headers } } }, NO_DOCUMENT);

        expect(shown?.headers).toEqual([
            { name: 'X-Total', value: '3', schema: '{\n  "type": "integer"\n}' },
        ]);
    });

    it('makes the example a status with a schema and none shown answers with', () => {
        const schema = { type: 'object', properties: { id: { type: 'integer' } } };
        const [made, ...rest] = responsesOf(
            {
                responses: {
                    '201': { content: { 'text/plain': {}, 'application/json': { schema } } },
                },
            },
            NO_DOCUMENT,
        );

        expect(rest).toEqual([]);
        expect(made).toMatchObject({
            name: '201',
            status: '201',
            contentType: 'application/json',
            schema: JSON.stringify(schema, null, 2),
        });
        expect(JSON.parse(made?.body ?? '')).toEqual({ id: 0 });
    });

    it('makes an empty body where the schema has no sample to give', () => {
        const responses = responsesOf(
            {
                responses: {
                    '200': { content: { 'a/b': { schema: { $ref: 'otro.yaml#/Mascota' } } } },
                },
            },
            NO_DOCUMENT,
        );

        expect(responses.map((response) => response.body)).toEqual(['']);
    });

    it('skips a schema that cannot be told as text instead of failing', () => {
        const loop: Record<string, unknown> = { type: 'object' };

        loop['items'] = loop;

        expect(
            responsesOf({ responses: { '200': { content: { 'a/b': { schema: loop } } } } }, {}),
        ).toEqual([{ name: '200', status: '200', contentType: 'a/b', body: '' }]);
        expect(
            responsesOf(
                { responses: { '200': { content: { 'a/b': { schema: loop, example: 'x' } } } } },
                NO_DOCUMENT,
            ),
        ).toEqual([{ name: '200', status: '200', contentType: 'a/b', body: 'x' }]);
    });
});

describe('an XML response whose example is data', () => {
    const answered = (media: Record<string, unknown>): string | undefined =>
        responsesOf(
            { responses: { '200': { content: { 'application/xml': media } } } },
            NO_DOCUMENT,
        )[0]?.body;

    it('is written as XML where a schema says how', () => {
        const schema = { type: 'object', properties: { id: { type: 'integer' } } };

        expect(answered({ schema, example: { id: 7 } })).toContain('<id>7</id>');
    });

    /** Nothing says how to name the elements: the data stays as the document gave it. */
    it('stays as the data it is where no schema says how', () => {
        expect(answered({ example: { id: 7 } })).toBe('{\n  "id": 7\n}');
    });
});
