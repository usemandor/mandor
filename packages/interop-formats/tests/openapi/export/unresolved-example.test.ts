import { describe, expect, it } from 'vitest';

import { writableExample } from '../../../src/openapi/export/unresolved-example.js';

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
