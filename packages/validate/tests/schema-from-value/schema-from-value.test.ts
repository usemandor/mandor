import { beforeAll, describe, expect, it } from 'vitest';

import { compileSchema } from '../../src/compile-schema/compile-schema.js';
import { loadSchemaChecker } from '../../src/schema-checker/schema-checker.js';
import { schemaFromValue } from '../../src/schema-from-value/schema-from-value.js';
import { mulberry32 } from '../../src/schema-to-value/random.js';
import { validateValue } from '../../src/validate-value/validate-value.js';

describe('schemaFromValue', () => {
    it('names every key of an object with the type of its value', () => {
        expect(schemaFromValue({ id: 5, sent: true, note: 'hola' })).toBe(
            [
                '{',
                '  "type": "object",',
                '  "properties": {',
                '    "id": {',
                '      "type": "number"',
                '    },',
                '    "sent": {',
                '      "type": "boolean"',
                '    },',
                '    "note": {',
                '      "type": "string"',
                '    }',
                '  }',
                '}',
            ].join('\n'),
        );
    });

    it('walks nested objects and arrays', () => {
        expect(schemaFromValue({ user: { name: 'Ada' }, tags: ['a', 'b'] })).toBe(
            [
                '{',
                '  "type": "object",',
                '  "properties": {',
                '    "user": {',
                '      "type": "object",',
                '      "properties": {',
                '        "name": {',
                '          "type": "string"',
                '        }',
                '      }',
                '    },',
                '    "tags": {',
                '      "type": "array",',
                '      "items": {',
                '        "type": "string"',
                '      }',
                '    }',
                '  }',
                '}',
            ].join('\n'),
        );
    });

    it('answers the bare type for empty objects, empty arrays and primitives at the root', () => {
        expect(schemaFromValue({})).toBe(['{', '  "type": "object"', '}'].join('\n'));
        expect(schemaFromValue([])).toBe(['{', '  "type": "array"', '}'].join('\n'));
        expect(schemaFromValue('hola')).toBe(['{', '  "type": "string"', '}'].join('\n'));
        expect(schemaFromValue(42)).toBe(['{', '  "type": "number"', '}'].join('\n'));
        expect(schemaFromValue(false)).toBe(['{', '  "type": "boolean"', '}'].join('\n'));
        expect(schemaFromValue(null)).toBe(['{', '  "type": "null"', '}'].join('\n'));
    });

    it('reads a template inside the value as the string it is', () => {
        expect(schemaFromValue({ id: '{{pedidoId}}' })).toBe(
            [
                '{',
                '  "type": "object",',
                '  "properties": {',
                '    "id": {',
                '      "type": "string"',
                '    }',
                '  }',
                '}',
            ].join('\n'),
        );
    });

    it('asks for every key it saw, in each object however deep, when told to', () => {
        expect(
            JSON.parse(
                schemaFromValue(
                    { user: { name: 'Ada' }, rows: [{ id: 1 }], none: {} },
                    { required: true },
                ),
            ),
        ).toEqual({
            type: 'object',
            properties: {
                user: {
                    type: 'object',
                    properties: { name: { type: 'string' } },
                    required: ['name'],
                },
                rows: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: { id: { type: 'number' } },
                        required: ['id'],
                    },
                },
                none: { type: 'object' },
            },
            required: ['user', 'rows', 'none'],
        });
    });

    it('asks for nothing unless told to', () => {
        expect(schemaFromValue({ id: 5 }, {})).toBe(schemaFromValue({ id: 5 }));
        expect(schemaFromValue({ id: 5 })).not.toContain('required');
    });

    /** JSON can name a key `__proto__`; the schema names it like any other key. */
    it('names a key called __proto__ as a property of its own', () => {
        expect(JSON.parse(schemaFromValue(JSON.parse('{"__proto__": 1}')))).toEqual({
            type: 'object',
            properties: { ['__proto__']: { type: 'number' } },
        });
    });
});

function schemaRead(value: unknown, required: boolean): unknown {
    return JSON.parse(schemaFromValue(value, { required }));
}

describe('the items of a list', () => {
    it('names every type the elements have, in the order they come', () => {
        expect(schemaRead([1, 'a', null, 2], false)).toEqual({
            type: 'array',
            items: { type: ['number', 'string', 'null'] },
        });
    });

    it('names every key of every object, and asks only for those all of them have', () => {
        expect(schemaRead([{ id: 1, name: 'a' }, { id: 'b', note: null }, null], true)).toEqual({
            type: 'array',
            items: {
                type: ['object', 'null'],
                properties: {
                    id: { type: ['number', 'string'] },
                    name: { type: 'string' },
                    note: { type: 'null' },
                },
                required: ['id'],
            },
        });
    });

    it('asks for no key when the objects share none', () => {
        expect(schemaRead([{}, { a: 1 }], true)).toEqual({
            type: 'array',
            items: { type: 'object', properties: { a: { type: 'number' } } },
        });
    });

    it('joins the lists inside the list', () => {
        expect(schemaRead([[], [1], ['a']], false)).toEqual({
            type: 'array',
            items: { type: 'array', items: { type: ['number', 'string'] } },
        });
    });

    it('promises nothing of a place where one value is not known yet', () => {
        expect(schemaRead([1, Infinity, 'a'], false)).toEqual({ type: 'array', items: {} });
    });

    it('reads a long list to its last element', () => {
        const rows = [...Array.from({ length: 100_000 }, () => 1), 'last'];

        expect(schemaRead(rows, false)).toEqual({
            type: 'array',
            items: { type: ['number', 'string'] },
        });
    });
});

/** A JSON value of any shape, lists with elements that differ among them included. */
function drawnValue(rng: () => number, depth: number): unknown {
    const pick = Math.floor(rng() * (depth === 0 ? 4 : 6));
    const size = Math.floor(rng() * 4);

    const DRAWS: (() => unknown)[] = [
        () => null,
        () => rng() < 0.5,
        () => Math.floor(rng() * 100),
        () => `s${String(size)}`,
        () => Array.from({ length: size }, () => drawnValue(rng, depth - 1)),
        () =>
            Object.fromEntries(
                ['a', 'b', 'c']
                    .filter(() => rng() < 0.6)
                    .map((key) => [key, drawnValue(rng, depth - 1)]),
            ),
    ];

    return DRAWS[pick]?.();
}

describe('the value a schema was written from', () => {
    beforeAll(async () => {
        await loadSchemaChecker();
    });

    it.each([false, true])('meets it, with required %s', (required) => {
        const rng = mulberry32(7);
        const refused = Array.from({ length: 300 }, () => drawnValue(rng, 3)).filter((value) => {
            const compiled = compileSchema(schemaFromValue(value, { required }));

            return !compiled.ok || validateValue(compiled.schema, value)?.length !== 0;
        });

        expect(refused).toEqual([]);
    });
});
