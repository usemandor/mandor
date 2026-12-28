import { describe, expect, it } from 'vitest';

import { mediaText } from '../../../src/openapi/import/json-text.js';
import { requestBodyOf } from '../../../src/openapi/import/map-request-body.js';
import { responsesOf } from '../../../src/openapi/import/map-responses.js';

const TEXT = { type: 'string' };
const NODE = { components: { schemas: { Name: TEXT } } };

function body(media: Record<string, unknown>, type = 'application/json'): string | undefined {
    return requestBodyOf({ requestBody: { content: { [type]: media } } }, NODE)?.value;
}

describe('a JSON body that is a text', () => {
    it.each([
        TEXT,
        { type: ['string', 'null'] },
        { anyOf: [TEXT, { type: 'null' }] },
        { $ref: '#/components/schemas/Name' },
    ])('is written as a JSON string for %j', (schema) => {
        expect(body({ schema, example: 'hola' })).toBe('"hola"');
    });

    it('is written so when it is made from the schema, in any JSON type', () => {
        expect(body({ schema: TEXT })).toBe('"string"');
        expect(body({ schema: TEXT, example: 'a' }, 'application/problem+json')).toBe('"a"');
    });

    it.each(['"hola"', '{{body}}', 'a {{b}}'])('keeps %s as it is written', (example) => {
        expect(body({ schema: TEXT, example })).toBe(example);
    });

    it('keeps a text the schema does not call one', () => {
        expect(body({ schema: { type: 'object' }, example: '{"a":1}' })).toBe('{"a":1}');
        expect(body({ schema: { type: ['string', 'object'] }, example: 'x' })).toBe('x');
        expect(body({ example: 'hola' })).toBe('hola');
    });

    it('is left alone in a type that is not JSON', () => {
        expect(body({ schema: TEXT, example: 'hola' }, 'text/plain')).toBe('hola');
    });

    it('takes an example of null for an example', () => {
        expect(body({ schema: { type: ['string', 'null'] }, example: null })).toBe('null');
        expect(body({ schema: TEXT, examples: { one: { value: null } } })).toBe('null');
    });

    it('is written so in the examples of a response', () => {
        const content = { 'application/json': { schema: TEXT, example: 'ok' } };
        const [shown] = responsesOf({ responses: { 200: { content } } }, {});
        const [made] = responsesOf(
            { responses: { 200: { content: { 'application/json': { schema: TEXT } } } } },
            {},
        );

        expect([shown?.body, made?.body]).toEqual(['"ok"', '"string"']);
    });
});

describe('the text of a value of a media type', () => {
    it('is quoted for a JSON type with its parameters too', () => {
        expect(mediaText('a', 'application/json; charset=utf-8', TEXT, {})).toBe('"a"');
    });
});
