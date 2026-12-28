import { describe, expect, it } from 'vitest';

import { operationsOf } from '../../../src/openapi/import/map-operations.js';
import { isXmlType, xmlSample } from '../../../src/openapi/import/xml-sample.js';

const TEXT = { type: 'string' };
const PET = {
    type: 'object',
    properties: {
        id: { type: 'integer', example: 1, xml: { attribute: true } },
        name: { ...TEXT, example: 'x', xml: { prefix: 'p', namespace: 'urn:p' } },
        tags: { type: 'array', items: { ...TEXT, xml: { name: 'tag' } }, xml: { wrapped: true } },
    },
};
const ROOT = { components: { schemas: { Pet: PET } } };

function compact(text: string | undefined): string | undefined {
    return text?.replaceAll(/\s*\n\s*/gu, '');
}

function operation(content: Record<string, unknown>, responses: Record<string, unknown> = {}) {
    const post = { requestBody: { content }, responses };
    const declared = { paths: { '/p': { post } }, ...ROOT };
    const followed = { ...post, requestBody: { content: followedContent(content) } };

    return operationsOf({ paths: { '/p': { post: followed } } }, declared)[0]?.http;
}

function followedContent(content: Record<string, unknown>): Record<string, unknown> {
    return JSON.parse(
        JSON.stringify(content).replaceAll(
            '{"$ref":"#/components/schemas/Pet"}',
            JSON.stringify(PET),
        ),
    ) as Record<string, unknown>;
}

describe('the XML a schema describes', () => {
    it.each(['application/xml', 'text/xml; charset=utf-8', 'application/atom+xml'])(
        'is asked of %s',
        (type) => {
            expect(isXmlType(type)).toBe(true);
        },
    );

    it('is not asked of another type', () => {
        expect(isXmlType('application/json')).toBe(false);
    });

    it('writes the value the document gives under the name of the model', () => {
        const given = { value: { name: 'Given' } };

        expect(compact(xmlSample({ $ref: '#/components/schemas/Pet' }, ROOT, given))).toContain(
            '>Given<',
        );
    });

    it('takes its names, attributes, wrappers and prefixes from the schema', () => {
        expect(compact(xmlSample({ $ref: '#/components/schemas/Pet' }, ROOT))).toBe(
            '<Pet id="1"><p:name xmlns:p="urn:p">x</p:name><tags><tag>string</tag></tags></Pet>',
        );
    });

    it('calls the root by the name the schema gives it, else root', () => {
        const schema = { type: 'object', properties: { a: TEXT } };

        expect(compact(xmlSample(schema, {}))).toBe('<root><a>string</a></root>');
        expect(compact(xmlSample({ ...schema, xml: { name: 'pet' } }, {}))).toBe(
            '<pet><a>string</a></pet>',
        );
        expect(compact(xmlSample({ properties: { a: TEXT } }, {}))).toBeDefined();
    });

    it('writes a value the document gives as XML too', () => {
        expect(compact(xmlSample({ type: 'object' }, {}, { value: { a: 1 } }))).toBe(
            '<root><a>1</a></root>',
        );
    });

    it('is nothing where no schema says what to write', () => {
        expect(xmlSample({}, {})).toBeUndefined();
        expect(xmlSample({ $ref: './other.json' }, {})).toBeUndefined();
        expect(xmlSample({ type: 'array' }, {})).toBeUndefined();
    });
});

describe('an operation that sends and answers XML', () => {
    const schema = { $ref: '#/components/schemas/Pet' };

    it('fills its body with XML named after the component', () => {
        const body = operation({ 'application/xml': { schema } })?.requestBody?.value;

        expect(compact(body)).toContain('<Pet id="1">');
    });

    it('keeps an example written as text, and writes a structured one as XML', () => {
        const written = operation({ 'application/xml': { schema, example: '<a/>' } });
        const structured = operation({ 'application/xml': { schema, example: { id: 7 } } });

        expect(written?.requestBody?.value).toBe('<a/>');
        expect(compact(structured?.requestBody?.value)).toBe('<Pet><id>7</id></Pet>');
    });

    it('keeps the example as it is where no schema says how to write it', () => {
        const http = operation({ 'application/xml': { example: { a: 1 } } });

        expect(http?.requestBody?.value).toBe('{\n  "a": 1\n}');
    });

    it('writes the examples of its responses as XML', () => {
        const content = { 'application/xml': { schema } };
        const shown = { 'application/xml': { schema, example: { id: 7 } } };
        const made = operation({}, { 200: { content } })?.responses;
        const given = operation({}, { 200: { content: shown } })?.responses;

        expect(compact(made?.[0]?.body)).toContain('<Pet id="1">');
        expect(compact(given?.[0]?.body)).toBe('<Pet><id>7</id></Pet>');
    });
});
