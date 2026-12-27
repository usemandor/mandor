import { describe, expect, it } from 'vitest';

import { responsesOf } from '../../../src/openapi/export/document-responses.js';
import { asWritten } from '../../../src/openapi/export/schema-components.js';
import { exampleOf } from '../support/answered.js';

const CREATED = {
    name: '201',
    status: '201',
    contentType: 'application/json',
    body: '{"id":1}',
};

describe('the responses of an operation, with the schema of each example', () => {
    it('says nothing when there is no example', () => {
        expect(responsesOf([])).toBeUndefined();
    });

    it('puts the schema of the example in its media type', () => {
        expect(responsesOf([{ ...CREATED, schema: '{"type":"object"}' }])).toEqual({
            '201': {
                description: 'Created',
                content: {
                    'application/json': { schema: { type: 'object' }, example: { id: 1 } },
                },
            },
        });
    });

    it('leaves the schema open for an example that has none, or whose text cannot be read', () => {
        const other = { ...CREATED, name: '404', status: '404', schema: '{"type":' };

        expect(responsesOf([CREATED, other])).toEqual({
            '201': {
                description: 'Created',
                content: { 'application/json': { schema: {}, example: { id: 1 } } },
            },
            '404': {
                description: 'Not Found',
                content: { 'application/json': { schema: {}, example: { id: 1 } } },
            },
        });
    });

    it('writes once the schema the examples of a type share', () => {
        const schema = '{"type":"object"}';
        const media = responsesOf([
            { ...CREATED, name: 'uno', schema },
            { ...CREATED, name: 'otro', schema: '{ "type": "object" }' },
        ]);

        expect(media).toMatchObject({
            '201': { content: { 'application/json': { schema: { type: 'object' } } } },
        });
    });

    it('writes no example for a response with nothing to show', () => {
        const schema = '{"type":"object","properties":{"id":{"type":"integer"}}}';
        const media = responsesOf([
            { ...CREATED, name: 'lleno', body: '{"id":1}', schema },
            { ...CREATED, name: 'vacío', body: '{"id":"{{id}}"}', schema },
        ]);
        const response = media?.['201'] as {
            content: Record<string, { examples?: Record<string, unknown> }>;
        };

        expect(Object.keys(response.content['application/json']?.examples ?? {})).toEqual([
            'lleno',
        ]);
    });

    it('writes the different shapes of one type as any of them', () => {
        const media = responsesOf([
            { ...CREATED, name: 'completo', schema: '{"type":"object"}' },
            { ...CREATED, name: 'paginado', schema: '{"type":"array"}' },
            { ...CREATED, name: 'libre' },
        ]);

        expect(media).toMatchObject({
            '201': {
                content: {
                    'application/json': {
                        schema: { anyOf: [{ type: 'object' }, { type: 'array' }] },
                    },
                },
            },
        });
    });
});

describe('the key of a response in the document', () => {
    const UNSAID = { name: 'response', status: '', contentType: 'text/plain', body: 'hola' };

    function keysOf(...statuses: string[]): string[] {
        return Object.keys(
            responsesOf(statuses.map((status) => ({ ...UNSAID, name: status, status }))) ?? {},
        );
    }

    function labelsOf(document: Record<string, unknown> | undefined, key: string): string[] {
        const response = document?.[key] as {
            content: Record<string, { examples?: Record<string, unknown> }>;
        };

        return Object.keys(response.content['text/plain']?.examples ?? {});
    }

    it('writes a response without a status under default, never under an empty key', () => {
        expect(keysOf('')).toEqual(['default']);
    });

    it('keeps the codes and the ranges, and sends anything else to default', () => {
        expect(keysOf('200', '599', '2xx', '4XX')).toEqual(['200', '599', '2XX', '4XX']);
        expect(keysOf('99', '600', '0200', 'OK', '20x', 'default', ' 200')).toEqual(['default']);
    });

    it('keeps every response that shares the default key, however they are named', () => {
        const document = responsesOf([
            UNSAID,
            UNSAID,
            { ...UNSAID, status: 'default' },
            { ...UNSAID, name: 'Raro', status: 'teapot' },
            { ...UNSAID, name: 'response 2' },
        ]);

        expect(labelsOf(document, 'default')).toEqual([
            'response',
            'response 2',
            'response 3',
            'Raro (teapot)',
            'response 2 2',
        ]);
    });

    it('keeps in the name the text of a status that names itself', () => {
        expect(labelsOf(responsesOf([{ ...UNSAID, name: 'OK', status: 'OK' }]), 'default')).toEqual(
            ['OK'],
        );
    });

    it('writes as the lone example the response that only says it has no status', () => {
        expect(responsesOf([{ ...UNSAID, name: 'default' }])).toMatchObject({
            default: { content: { 'text/plain': { example: 'hola' } } },
        });
    });

    it('keeps both of two responses of one code and one name', () => {
        const same = { ...UNSAID, name: 'Ok', status: '200' };

        expect(labelsOf(responsesOf([same, same]), '200')).toEqual(['Ok', 'Ok 2']);
    });
});

describe('the names the app gives an example', () => {
    const GIVEN = ['New example', 'Nuevo ejemplo'];

    it.each(['New example', 'Nuevo ejemplo', 'Nuevo ejemplo (2)'])(
        'is never what a response says of itself: %s',
        (name) => {
            const answers = [exampleOf({ name, status: '404' })];

            expect(responsesOf(answers, asWritten, GIVEN)).toMatchObject({
                '404': { description: 'Not Found' },
            });
        },
    );

    it('leaves the phrase when only some answers of a code were named', () => {
        const answers = [
            exampleOf({ name: 'New example' }),
            exampleOf({ name: 'Every pet', body: '[]' }),
        ];

        expect(responsesOf(answers, asWritten, GIVEN)).toMatchObject({
            '200': { description: 'OK' },
        });
    });
});
