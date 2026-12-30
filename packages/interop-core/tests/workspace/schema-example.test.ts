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

describe('a field told by an example written above it', () => {
    const field = { type: 'string' };

    function object(properties: Record<string, unknown>, more: Record<string, unknown> = {}) {
        return { type: 'object', properties, ...more };
    }

    it.each([
        ['the list at the root', { examples: [{ clave: 'x' }] }],
        ['the single one at the root', { example: { clave: 'x' } }],
    ])('takes what %s says at its place', (_name, more) => {
        const schema = object({ clave: field }, more);

        expect(withSchemaExamples({ clave: VARIABLE }, schema)).toEqual({ clave: 'x' });
    });

    it('prefers its own example, then the nearest level above that has its place', () => {
        const near = object(
            { a: { ...field, example: 'own' }, b: field, c: field },
            { example: { a: 'near', b: 'near' } },
        );
        const schema = object({ in: near }, { example: { in: { b: 'far', c: 'far' } } });
        const value = { in: { a: VARIABLE, b: VARIABLE, c: VARIABLE } };

        expect(withSchemaExamples(value, schema)).toEqual({
            in: { a: 'own', b: 'near', c: 'far' },
        });
    });

    it('takes in a list the item at its position, or else the first', () => {
        const items = object({ id: field });
        const schema = { type: 'array', items, examples: [[{ id: 'a' }, { id: 'b' }]] };
        const value = [{ id: VARIABLE }, { id: VARIABLE }, { id: VARIABLE }];

        expect(withSchemaExamples(value, schema)).toEqual([{ id: 'a' }, { id: 'b' }, { id: 'a' }]);
    });

    it('takes what the example of a whole list says', () => {
        const schema = object({ tags: { type: 'array', items: field, example: ['t'] } });

        expect(withSchemaExamples({ tags: [VARIABLE] }, schema)).toEqual({ tags: ['t'] });
    });

    it('reaches the fields of a definition it calls', () => {
        const schema = {
            $ref: '#/$defs/A',
            example: { clave: 'x' },
            $defs: { A: object({ clave: field }) },
        };

        expect(withSchemaExamples({ clave: VARIABLE }, schema)).toEqual({ clave: 'x' });
    });

    it.each([
        ['type', { type: 'integer' }, 'x'],
        ['names', { enum: ['a'] }, 'x'],
        ['length', { maxLength: 1 }, 'xy'],
        ['pattern', { pattern: '^\\d+$' }, 'x'],
        ['pattern that is not run', { pattern: '^(?=.)([a-z]+-?){1,40}$' }, 'a'],
        ['minimum', { type: 'number', minimum: 5 }, 4],
        ['exclusive maximum', { type: 'number', exclusiveMaximum: 5 }, 5],
        ['definition', { $ref: '#/$defs/A' }, 'x'],
    ])('keeps its variable when the example above breaks its %s', (_name, own, told) => {
        const schema = object({ v: own }, { example: { v: told }, $defs: { A: { maxLength: 0 } } });
        const value = { v: VARIABLE };

        expect(withSchemaExamples(value, schema)).toBe(value);
    });

    it('is not told by an example that holds a variable too', () => {
        const value = { clave: VARIABLE };
        const schema = object({ clave: field }, { example: { clave: '{{other}}' } });

        expect(withSchemaExamples(value, schema)).toBe(value);
    });

    it('changes nothing that holds no variable', () => {
        const value = { clave: 'mine', other: VARIABLE };
        const schema = object({ clave: field }, { example: { clave: 'x', other: 'y' } });

        expect(withSchemaExamples(value, schema)).toEqual({ clave: 'mine', other: 'y' });
    });
});
