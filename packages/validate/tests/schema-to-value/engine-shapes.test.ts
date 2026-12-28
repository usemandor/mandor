import { beforeAll, describe, expect, it } from 'vitest';

import { loadSchemaChecker } from '../../src/schema-checker/schema-checker.js';
import {
    clashingLeftOut,
    conditionKept,
    containedPlaced,
} from '../../src/schema-to-value/engine-shapes.js';
import { refusedSamples } from '../support/refused-samples.js';

beforeAll(async () => {
    await loadSchemaChecker();
});

const CARD = {
    type: 'object',
    required: ['kind'],
    properties: { kind: { enum: ['card', 'cash'] } },
    if: { properties: { kind: { const: 'card' } } },
    then: { required: ['number'], properties: { number: { type: 'integer' } } },
};

describe('a condition inside a choice', () => {
    it.each<[string, object]>([
        ['a oneOf', { oneOf: [CARD] }],
        ['an anyOf', { anyOf: [CARD, { type: 'null' }] }],
        ['the choice of each item', { type: 'array', minItems: 3, items: { oneOf: [CARD] } }],
    ])('asks for what its then asks, inside %s', (_name, schema) => {
        expect(refusedSamples(schema)).toEqual([]);
    });

    it('stays where it is beside a choice of its own', () => {
        const written: Record<string, unknown> = { if: {}, then: {}, anyOf: [{}] };

        conditionKept(written);

        expect(written['if']).toEqual({});
    });
});

describe('what a list contains beside its tuple', () => {
    const tuple = [{ type: 'string' }, { type: 'integer' }];

    it.each<[string, object]>([
        [
            'with room after it',
            { prefixItems: [{ type: 'string' }], contains: { type: 'integer' } },
        ],
        [
            'several times',
            { prefixItems: tuple, contains: { type: 'boolean' }, minContains: 2, maxContains: 3 },
        ],
        ['in a closed tuple', { prefixItems: tuple, items: false, contains: { type: 'integer' } }],
    ])('leaves the tuple as named, %s', (_name, schema) => {
        expect(refusedSamples({ type: 'array', ...schema })).toEqual([]);
    });
});

describe('a property that falls under a pattern of another type', () => {
    const clashing = {
        type: 'object',
        properties: { 'x-y': { type: 'integer' } },
        patternProperties: { '^x-': { type: 'string' } },
    };

    it('is left out where nothing requires it', () => {
        expect(refusedSamples(clashing)).toEqual([]);
    });

    it('stays where it is required', () => {
        const written: Record<string, unknown> = { ...clashing, required: ['x-y'] };

        clashingLeftOut(written);

        expect(written['properties']).toEqual(clashing.properties);
    });
});

describe('which properties a pattern of another type leaves out', () => {
    function kept(property: unknown, pattern = '^x-'): boolean {
        const written: Record<string, unknown> = {
            properties: { 'x-y': property },
            patternProperties: { [pattern]: { type: 'string' } },
        };

        clashingLeftOut(written);

        return Reflect.get(written['properties'] as object, 'x-y') !== false;
    }

    it.each<[string, unknown]>([
        ['a const', { const: 7 }],
        ['a list of nulls', { enum: [null] }],
        ['a list of lists', { enum: [[1]] }],
    ])('reads the type of %s where none is written', (_name, property) => {
        expect(kept(property)).toBe(false);
    });

    it.each<[string, unknown, string?]>([
        ['is a const of the type of the pattern', { const: 'a' }],
        ['is a boolean schema, which names no type', true],
        ['falls under a pattern that is no regular expression', { type: 'integer' }, '('],
    ])('keeps one that %s', (_name, property, pattern) => {
        expect(kept(property, pattern)).toBe(true);
    });
});

describe('where a condition and what a list contains are written', () => {
    it.each<[string, object]>([
        ['a then alone', { then: { required: ['a'] } }],
        ['an else alone', { else: { required: ['b'] } }],
    ])('keeps %s after what the schema already applies', (_name, branch) => {
        const written: Record<string, unknown> = { allOf: [{ type: 'object' }], if: {}, ...branch };

        conditionKept(written);

        expect(written).toEqual({ allOf: [{ type: 'object' }, { if: {}, ...branch }] });
    });

    it.each<[string, object, object]>([
        [
            'keeps a floor higher than the tuple needs',
            { minItems: 4, maxItems: 8 },
            { prefixItems: [{ type: 'number' }, { type: 'integer' }], minItems: 4, maxItems: 8 },
        ],
        [
            'lays it over a position where the list has no room after the tuple',
            { maxItems: 1 },
            { prefixItems: [{ allOf: [{ type: 'number' }, { type: 'integer' }] }], maxItems: 1 },
        ],
    ])('%s', (_name, bounds, placed) => {
        const written: Record<string, unknown> = {
            prefixItems: [{ type: 'number' }],
            contains: { type: 'integer' },
            ...bounds,
        };

        containedPlaced(written);

        expect(written).toEqual(placed);
    });
});
