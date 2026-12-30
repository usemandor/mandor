import { describe, expect, it } from 'vitest';

import { schemaExample, withSchemaExamples } from '../../src/workspace/schema-example.js';

const VARIABLE = '{{id}}';

describe('the example a schema brings of a value', () => {
    it.each([
        ['the first of its list', { examples: ['a', 'b'] }, 'a'],
        ['its single one', { example: 'a' }, 'a'],
        ['the one of what it calls', { $ref: '#/$defs/A', $defs: { A: { examples: ['a'] } } }, 'a'],
        ['the one of its own branch', { oneOf: [{ type: 'integer' }, { example: 'a' }] }, 'a'],
    ])('is %s', (_name, schema, value) => {
        expect(schemaExample(VARIABLE, schema)).toEqual({ value });
    });

    it('is none for a schema that brings none, or that takes nothing', () => {
        expect(schemaExample(VARIABLE, { type: 'string' })).toBeUndefined();
        expect(schemaExample(VARIABLE, { $ref: 'https://a.test/b' })).toBeUndefined();
    });
});

describe('a value told by the examples of its schema', () => {
    it('changes only the texts a variable is left in, each by the example of its place', () => {
        const schema = {
            properties: { list: { items: { examples: ['i'] } } },
            additionalProperties: { examples: ['o'] },
        };

        expect(withSchemaExamples({ list: [VARIABLE, 'x'], other: VARIABLE }, schema)).toEqual({
            list: ['i', 'x'],
            other: 'o',
        });
    });

    it('is the same value where nothing changes', () => {
        const value = { list: [VARIABLE], n: 1 };

        expect(withSchemaExamples(value, { type: 'object' })).toBe(value);
        expect(withSchemaExamples('x', { examples: ['a'] })).toBe('x');
    });
});
