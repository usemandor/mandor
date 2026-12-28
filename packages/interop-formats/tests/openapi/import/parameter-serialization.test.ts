import { describe, expect, it } from 'vitest';

import { parametersOf } from '../../../src/openapi/import/map-parameters.js';

const TEXT = { type: 'string' };
const TEXTS = { type: 'array', items: TEXT };
const OBJECT = { type: 'object' };
const PAIR = { a: 1, b: 'x' };

function sent(parameter: Record<string, unknown>) {
    const rows = parametersOf({}, { parameters: [{ name: 'f', in: 'query', ...parameter }] });

    return rows.map(({ name, value }) => `${name}=${value}`);
}

describe('the rows a parameter is sent as', () => {
    it.each([
        ['spaceDelimited', 'f=a b'],
        ['pipeDelimited', 'f=a|b'],
    ])('joins a %s list as its style says', (style, row) => {
        expect(sent({ style, schema: TEXTS, example: ['a', 'b'] })).toEqual([row]);
    });

    it('repeats a delimited list only when it says it explodes', () => {
        const parameter = { style: 'pipeDelimited', explode: true, schema: TEXTS };

        expect(sent({ ...parameter, example: ['a', 'b'] })).toEqual(['f=a', 'f=b']);
    });

    it('gives each key of an exploded object its own row', () => {
        expect(sent({ schema: OBJECT, example: PAIR })).toEqual(['a=1', 'b=x']);
        expect(sent({ schema: OBJECT, example: { l: ['1', '2'] } })).toEqual(['l=1', 'l=2']);
    });

    it('joins an object that does not explode, or goes in a path or a header', () => {
        const parameter = { schema: OBJECT, example: PAIR };

        expect(sent({ ...parameter, explode: false })).toEqual(['f=a,1,b,x']);
        expect(sent({ ...parameter, style: 'pipeDelimited' })).toEqual(['f=a|1|b|x']);
        expect(sent({ ...parameter, in: 'header' })).toEqual(['f=a,1,b,x']);
        expect(sent({ ...parameter, in: 'path', explode: true })).toEqual(['f=a=1,b=x']);
        expect(sent({ ...parameter, in: 'cookie' })).toEqual(['f=a,1,b,x']);
    });

    it('names each key of a deep object inside its parameter', () => {
        const example = { a: 1, o: { p: 'q' }, l: ['1', '2'] };

        expect(sent({ style: 'deepObject', schema: OBJECT, example })).toEqual([
            'f[a]=1',
            'f[o][p]=q',
            'f[l]=1',
            'f[l]=2',
        ]);
    });

    it('keeps the contract of each key on its row', () => {
        const schema = { type: 'object', properties: { a: { type: 'integer' } } };
        const [row] = parametersOf(
            {},
            { parameters: [{ name: 'f', in: 'query', schema, example: { a: 1 } }] },
        );

        expect(row?.schema).toBe('{"type":"integer"}');
    });

    it('asks for the keys of an object with no value by what each property says', () => {
        const properties = { a: { type: 'integer', default: 1 }, b: { example: 'e' }, c: TEXT };
        const schema = { type: 'object', properties };

        expect(sent({ schema })).toEqual(['a=1', 'b=e', 'c=']);
        expect(sent({ schema, style: 'deepObject' })).toEqual(['f[a]=1', 'f[b]=e', 'f[c]=']);
        expect(sent({ schema, in: 'header' })).toEqual(['f=']);
    });

    it('keeps one row for an object that holds nothing', () => {
        expect(sent({ schema: OBJECT, example: {} })).toEqual(['f=']);
        expect(sent({ schema: OBJECT })).toEqual(['f=']);
    });

    it('reads an object the document writes as its JSON text', () => {
        expect(sent({ schema: OBJECT, example: '{"a":1}' })).toEqual(['a=1']);
        expect(sent({ schema: TEXT, example: '{"a":1}' })).toEqual(['f={"a":1}']);
    });

    it('reads a list the document writes as its JSON text', () => {
        expect(sent({ schema: TEXTS, example: '["a","b"]' })).toEqual(['f=a', 'f=b']);
        expect(sent({ required: true, schema: TEXTS })).toEqual(['f=']);
    });

    it('writes a parameter described by a media type as its compact text', () => {
        const media = (content: Record<string, unknown>) => ({
            content: { 'application/json': content },
        });

        expect(sent(media({ schema: OBJECT, example: PAIR }))).toEqual(['f={"a":1,"b":"x"}']);
        expect(sent(media({ examples: { one: { value: [1] } } }))).toEqual(['f=[1]']);
        expect(sent(media({ schema: { default: 'd' } }))).toEqual(['f=d']);
        expect(sent(media({ example: '{ "a": 1 }' }))).toEqual(['f={ "a": 1 }']);
        expect(sent(media({}))).toEqual(['f=']);
        expect(sent({ content: {} })).toEqual(['f=']);
    });

    it.each([
        ['tsv', 'query', 'f=a\tb'],
        ['ssv', 'header', 'f=a b'],
        ['pipes', 'path', 'f=a|b'],
    ])('joins as the %s format of a Swagger document says', (format, place, row) => {
        const parameter = { in: place, schema: TEXTS, example: ['a', 'b'] };

        expect(sent({ ...parameter, 'x-collection-format': format })).toEqual([row]);
    });

    it('takes the first allowed value of a required parameter nothing else fills', () => {
        const schema = { type: 'string', enum: ['x', 'y'] };

        expect(sent({ required: true, schema })).toEqual(['f=x']);
        expect(sent({ required: true, schema: { type: 'array', items: schema } })).toEqual(['f=x']);
        expect(sent({ required: true, schema: { ...schema, default: 'y' } })).toEqual(['f=y']);
        expect(sent({ schema })).toEqual(['f=']);
        expect(sent({ required: true, content: { 'text/plain': { schema } } })).toEqual(['f=x']);
    });

    it('writes the name of a key so it arrives as the document says it', () => {
        expect(sent({ schema: OBJECT, example: { 'a+b': 'c+d' } })).toEqual(['a%2Bb=c%2Bd']);
    });
});
