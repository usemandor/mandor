import { beforeAll, describe, expect, it } from 'vitest';

import { loadSchemaChecker } from '../../src/schema-checker/schema-checker.js';
import { deepestLevel } from '../../src/schema-to-value/sample-bounds.js';
import { schemaToValue } from '../../src/schema-to-value/schema-to-value.js';

beforeAll(async () => {
    await loadSchemaChecker();
});

function drawn(schema: object): unknown {
    return JSON.parse(schemaToValue(JSON.stringify(schema), { seed: 1 }));
}

/** A chain of `$defs`, each a list of the next with a floor of its own. */
function chain(levels: number, floor: number): object {
    const defs = Object.fromEntries(
        Array.from({ length: levels }, (_, level) => [
            `d${String(level)}`,
            { type: 'array', minItems: floor, items: { $ref: `#/$defs/d${String(level + 1)}` } },
        ]),
    );

    return { $ref: '#/$defs/d0', $defs: { ...defs, [`d${String(levels)}`]: { type: 'string' } } };
}

/** The schema is anyone's: a document imported decides how much a sample of it weighs. */
describe('what a sample is held to', () => {
    it('caps the floor and the ceiling of a list at what an editor can show', () => {
        const list = { type: 'array', items: { type: 'integer' } };

        expect(drawn({ ...list, minItems: 1e9 })).toHaveLength(64);
        expect((drawn({ ...list, maxItems: 1e9 }) as unknown[]).length).toBeLessThanOrEqual(64);
    });

    it('caps the floor and the ceiling of a text', () => {
        const floor = (drawn({ type: 'string', minLength: 1e9 }) as string).length;

        expect(floor).toBeGreaterThanOrEqual(1024);
        expect(floor).toBeLessThan(2048);
        expect((drawn({ type: 'string', maxLength: 1e9 }) as string).length).toBeLessThanOrEqual(
            1024,
        );
    });

    it('draws nothing where floors multiply past what a sample can hold', () => {
        let nested: object = { type: 'integer' };

        for (let level = 0; level < 5; level += 1) {
            nested = { type: 'array', items: nested, minItems: 8 };
        }

        expect(drawn(nested)).toEqual({});
        expect(drawn(chain(30, 8))).toEqual({});
        expect(drawn({ type: 'array', prefixItems: [nested], minItems: 2 })).toEqual({});
    });

    it('draws a schema that refers to itself, or nests floors an editor can hold', () => {
        const tree = {
            type: 'object',
            properties: { kids: { type: 'array', minItems: 2, items: { $ref: '#' } } },
        };

        expect(drawn(tree)).toHaveProperty('kids.length', 2);
        expect(drawn(chain(2, 3))).toHaveLength(3);
    });

    it('reads a reference that points nowhere as one that weighs nothing', () => {
        const lost = { type: 'object', properties: { a: { $ref: '#/$defs/none' } } };

        expect(drawn({ ...lost, minProperties: 0 })).toBeTypeOf('object');
        expect(drawn({ $ref: 'https://example.com/schema' })).toBeTypeOf('object');
    });

    it('draws a list that may not repeat, of items written from a pattern', () => {
        const codes = drawn({
            type: 'array',
            uniqueItems: true,
            minItems: 3,
            items: { type: 'string', pattern: '^\\d{4}$' },
        }) as string[];

        expect(new Set(codes).size).toBe(codes.length);
        expect(codes.length).toBeGreaterThanOrEqual(3);
    });

    it('draws a list that may not repeat when it asks for no item, and keeps its own const', () => {
        const list = { type: 'array', uniqueItems: true };

        expect(drawn({ ...list, items: { type: 'string', pattern: '^\\d+$' } })).toBeInstanceOf(
            Array,
        );
        expect(
            drawn({ ...list, minItems: 1, items: { type: 'string', const: '7', pattern: '7' } }),
        ).toEqual(['7']);
    });

    it('fills the properties of a oneOf with a single branch', () => {
        const branch = { type: 'object', properties: { r: { const: 'R' } } };

        expect(drawn({ oneOf: [branch] })).toEqual({ r: 'R' });
    });

    it('draws a duration that lasts', () => {
        const list = drawn({
            type: 'array',
            minItems: 64,
            items: { type: 'string', format: 'duration' },
        }) as string[];

        expect(list.filter((each) => !/[1-9]/.test(each))).toEqual([]);
    });

    it('leaves out a pattern whose repetitions would write a book', () => {
        const long = drawn({ type: 'string', pattern: '^(a{1000}){1000}$' }) as string;
        const unread = drawn({ type: 'string', pattern: '(?=a)a{1000000000}' }) as string;

        expect(long.length).toBeLessThan(2_000);
        expect(unread.length).toBeLessThan(2_000);
    });
});

describe('how deep a sample goes', () => {
    it('goes past what the engine does by itself where the schema ends', () => {
        expect(deepestLevel({ type: 'object', properties: { a: { type: 'string' } } })).toBe(16);
    });

    it('is left to the engine where a schema refers to itself or is too wide', () => {
        const wide = Array.from({ length: 20_000 }, (_, at): [string, object] => [
            `p${String(at)}`,
            {},
        ]);

        expect(deepestLevel({ properties: { next: { $ref: '#' } } })).toBeUndefined();
        expect(deepestLevel({ properties: Object.fromEntries(wide) })).toBeUndefined();
    });
});

/** A schema applied to its own value never ends: the checker refuses it and so does the draw. */
describe('a schema that applies itself in place', () => {
    const pet = { type: 'object', oneOf: [{ $ref: '#/$defs/dog' }] };
    const dog = { allOf: [{ $ref: '#/$defs/pet' }] };

    it.each<[string, object]>([
        ['through an allOf', { type: 'object', allOf: [{ $ref: '#' }] }],
        ['as a discriminated parent does', { $ref: '#/$defs/pet', $defs: { pet, dog } }],
    ])('leaves an empty object to edit, %s', (_name, schema) => {
        expect(drawn(schema)).toEqual({});
    });
});
