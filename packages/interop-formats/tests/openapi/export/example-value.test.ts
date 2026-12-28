import { describe, expect, it } from 'vitest';

import { documentJsonOf } from '@mandor/interop-core';
import {
    bodyExample,
    exampleValue,
    typedExample,
} from '../../../src/openapi/export/example-value.js';

describe('the value an example travels as, read the other way', () => {
    it.each([['application/json'], ['application/x-www-form-urlencoded'], ['multipart/form-data']])(
        'parses the structured text of %s',
        (contentType) => {
            expect(exampleValue('{\n  "a": 1\n}', contentType)).toEqual({ a: 1 });
            expect(exampleValue('{"a":1}', contentType)).toEqual({ a: 1 });
        },
    );

    it('keeps a text that parses to a text as written', () => {
        expect(exampleValue('"texto"', 'application/json')).toBe('"texto"');
    });

    it('keeps the text that no JSON parses as written', () => {
        expect(exampleValue('sin json', 'application/json')).toBe('sin json');
    });

    it('holds the structure of a JSON whose numbers a double would change, its digits apart', () => {
        const value = exampleValue('{"id":9223372036854775807,"e":1e400}', 'application/json');

        expect(value).toHaveProperty('id');
        expect(documentJsonOf(value)).toBe('{\n  "id": 9223372036854775807,\n  "e": 1e400\n}\n');
    });

    it('keeps the plain text of every other content type as written', () => {
        expect(exampleValue('hola', 'text/plain')).toBe('hola');
        expect(exampleValue('{"a":1}', 'text/plain')).toBe('{"a":1}');
    });

    it.each(['application/json', 'application/x-www-form-urlencoded', 'multipart/form-data'])(
        'answers the text back from %s, for the samples the import normalizes',
        (contentType) => {
            const texts = ['{\n  "a": 1\n}', '[\n  1,\n  2\n]', '"texto"', 'sin json', '', '10'];

            for (const text of texts) {
                const value = exampleValue(text, contentType);
                const back = typeof value === 'string' ? value : JSON.stringify(value, null, 2);

                expect(back).toBe(text);
            }
        },
    );
});

describe('the example of a form', () => {
    it('keeps what a JSON example already types, and reads each text as its field asks', () => {
        const body = {
            value: '{"count":"2","sent":true,"tags":["1","2"]}',
            contentType: 'multipart/form-data',
        };
        const schema = {
            properties: {
                count: { type: 'integer' },
                sent: { type: 'boolean' },
                tags: { type: 'array', items: { type: 'integer' } },
            },
        };

        expect(bodyExample(body, schema)).toEqual({ count: 2, sent: true, tags: [1, 2] });
    });
});

describe('the example of a long number', () => {
    it.each(['integer', 'number'])('is a number where the schema says %s', (type) => {
        const example = typedExample('9223372036854775807', { type });

        expect(documentJsonOf({ example })).toBe('{\n  "example": 9223372036854775807\n}\n');
    });

    it('is the number of each field of a form that asks for one', () => {
        const form = bodyExample(
            { value: '{"id":"9223372036854775807"}', contentType: 'multipart/form-data' },
            { type: 'object', properties: { id: { type: 'integer' } } },
        );

        expect(documentJsonOf(form)).toBe('{\n  "id": 9223372036854775807\n}\n');
    });
});
