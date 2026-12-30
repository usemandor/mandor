import { describe, expect, it } from 'vitest';

import { writableExample } from '../../src/workspace/writable-example.js';

const UUID = { type: 'string', format: 'uuid' };
const VARIABLE = '{{id}}';

describe('an example a variable is left in', () => {
    it.each([
        ['every part of allOf', { allOf: [{ type: 'string' }, {}] }],
        ['one of anyOf', { anyOf: [UUID, { type: 'string' }] }],
        ['the definition it points at', { $ref: '#/$defs/a~1b', $defs: { 'a/b': {} } }],
        ['nothing to say', {}],
    ])('stays where %s takes a text', (_name, schema) => {
        expect(writableExample(VARIABLE, schema)).toBe(VARIABLE);
    });

    it.each([
        ['one part of allOf', { allOf: [{}, UUID] }],
        ['every one of oneOf', { oneOf: [UUID, { type: 'integer' }] }],
        ['the definition it points at', { $ref: '#/$defs/Id', $defs: { Id: UUID } }],
        ['a definition that is not there', { $ref: '#/$defs/Gone' }],
        ['a document elsewhere', { $ref: 'https://a.test/b' }],
        ['a schema that points at itself', { $ref: '#' }],
        ['a schema that takes nothing', { allOf: [false] }],
    ])('leaves where %s does not', (_name, schema) => {
        expect(writableExample(VARIABLE, schema)).toBeUndefined();
    });

    it.each([
        ['minLength', { minLength: 6 }],
        ['maxLength', { maxLength: 6 }],
    ])('stays when the text as written fits its %s', (_word, limit) => {
        expect(writableExample(VARIABLE, { type: 'string', ...limit })).toBe(VARIABLE);
    });

    it.each([
        ['minLength', { minLength: 7 }],
        ['maxLength', { maxLength: 5 }],
    ])('leaves when the text as written breaks its %s', (_word, limit) => {
        expect(writableExample(VARIABLE, { type: 'string', ...limit })).toBeUndefined();
    });

    it('counts a length in code points, as a validator does', () => {
        const value = `${VARIABLE}\u{1F680}`;

        expect(writableExample(value, { maxLength: 7 })).toBe(value);
    });

    it('is checked by its shape, down to each property and item', () => {
        const value = { one: [VARIABLE], other: VARIABLE };
        const open = { type: 'object', properties: { one: { type: 'array' } } };

        expect(writableExample(value, open)).toBe(value);
        expect(writableExample(value, { ...open, additionalProperties: UUID })).toBeUndefined();
        expect(writableExample(value, { type: 'array' })).toBeUndefined();
        expect(writableExample([VARIABLE], { items: UUID })).toBeUndefined();
    });

    it('is not asked anything without a variable', () => {
        expect(writableExample({ id: 'no' }, { type: 'string' })).toEqual({ id: 'no' });
    });
});

describe('an example of one of several shapes', () => {
    const LOWER = { type: 'string', pattern: '^[a-z]+$' };

    function branch(kind: string, properties: Record<string, unknown>) {
        return {
            type: 'object',
            required: ['kind', ...Object.keys(properties)],
            properties: { kind: { const: kind }, ...properties },
        };
    }

    const SHAPES = [branch('x', { v: LOWER }), branch('y', { other: LOWER })];

    it.each([
        ['oneOf', { oneOf: SHAPES }],
        ['anyOf', { anyOf: SHAPES }],
        ['a union held by reference', { $ref: '#/$defs/U', $defs: { U: { oneOf: SHAPES } } }],
    ])('leaves when its own branch of %s does not take the variable', (_name, schema) => {
        expect(writableExample({ kind: 'x', v: VARIABLE }, schema)).toBeUndefined();
    });

    it('stays when its own branch takes it, whatever the others ask', () => {
        const value = { kind: 'x', v: VARIABLE };
        const oneOf = [branch('x', { v: { type: 'string' } }), branch('y', { other: LOWER })];

        expect(writableExample(value, { oneOf })).toBe(value);
    });

    it('leaves when no branch is its own', () => {
        const value = { kind: 'z', v: VARIABLE };

        expect(writableExample(value, { oneOf: SHAPES })).toBeUndefined();
    });

    it.each([
        ['a required key', {}, { required: ['w'] }],
        ['a closed object', {}, { properties: { w: {} }, additionalProperties: false }],
        ['a type', { n: 1 }, { properties: { n: { type: 'string' } } }],
        [
            'an enum inside a list',
            { list: [{ t: 'a' }] },
            { properties: { list: { items: { properties: { t: { enum: ['b'] } } } } } },
        ],
    ])('is not excused by a branch another %s rules out', (_name, told, foreign) => {
        const value = { v: VARIABLE, ...told };
        const own = { properties: { v: LOWER } };

        expect(writableExample(value, { oneOf: [own, foreign] })).toBeUndefined();
    });
});
