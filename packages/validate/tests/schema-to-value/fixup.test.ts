import { describe, expect, it } from 'vitest';

import { fixedForGeneration } from '../../src/schema-to-value/fixup.js';
import { mulberry32 } from '../../src/schema-to-value/random.js';

const RNG = mulberry32(1);

describe('fixedForGeneration', () => {
    it('answers a pattern with a value that meets it', () => {
        const fixed = fixedForGeneration(
            { properties: { code: { pattern: '^[A-Z]{3}-\\d{3}$', type: 'string' } } },
            RNG,
        ) as { properties: { code: { const: string } } };

        expect(fixed.properties.code.const).toMatch(/^[A-Z]{3}-\d{3}$/);
    });

    it('leaves a pattern alone when const, enum or a lookaround already say what the value is', () => {
        const fixed = fixedForGeneration(
            {
                properties: {
                    a: { const: 'fijo', pattern: '^x$' },
                    b: { enum: [1, 2], pattern: '^x$' },
                    c: { pattern: '^(?=\\d)' },
                },
            },
            RNG,
        ) as { properties: { a: object; b: object; c: object } };

        expect(fixed.properties.a).toEqual({ const: 'fijo', pattern: '^x$' });
        expect(fixed.properties.b).toEqual({ enum: [1, 2], pattern: '^x$' });
        expect(fixed.properties.c).toEqual({ pattern: '^(?=\\d)' });
    });

    it('drops a pattern that is no regex at all: the type it sits on answers', () => {
        const fixed = fixedForGeneration(
            { properties: { a: { pattern: '[', type: 'string' } } },
            RNG,
        ) as {
            properties: { a: object };
        };

        expect(fixed.properties.a).toEqual({ type: 'string' });
    });

    it('writes the tuple of items the way the engine reads it, without generating past it', () => {
        const tuple = fixedForGeneration(
            { items: [{ type: 'number' }, { type: 'string' }] },
            RNG,
        ) as { items: boolean; prefixItems: unknown[] };

        expect(tuple.prefixItems).toEqual([{ type: 'number' }, { type: 'string' }]);
        expect(tuple.items).toBe(false);
    });

    it('lets additionalItems say what comes past the tuple', () => {
        const tuple = fixedForGeneration(
            { additionalItems: { type: 'number' }, items: [{ type: 'string' }] },
            RNG,
        ) as { items: object };

        expect(tuple.items).toEqual({ type: 'number' });
    });

    it('walks into arrays and leaves the rest as it came', () => {
        expect(fixedForGeneration(['a', 1, null, { type: 'string' }], RNG)).toEqual([
            'a',
            1,
            null,
            { type: 'string' },
        ]);
        expect(fixedForGeneration('texto', RNG)).toBe('texto');
        expect(fixedForGeneration(null, RNG)).toBeNull();
        expect(fixedForGeneration(7, RNG)).toBe(7);
    });

    /** What a schema holds as data is not a schema, whatever its keys are called. */
    it('leaves the data of default, const, enum and the examples as written', () => {
        const data = { items: [1, 2], pattern: 'a+b', total: 3 };
        const schema = {
            const: data,
            default: data,
            enum: [data],
            example: data,
            examples: [data],
        };

        expect(fixedForGeneration(schema, RNG)).toEqual(schema);
    });

    it('still reads a property named like a keyword as the schema it is', () => {
        const tuple = { items: [{ type: 'string' }] };
        const fixed = fixedForGeneration(
            { properties: { default: tuple, items: [tuple], pattern: { type: 'string' } } },
            RNG,
        ) as { properties: Record<string, unknown> };
        const written = { items: false, prefixItems: [{ type: 'string' }] };

        expect(fixed.properties).toEqual({
            default: written,
            items: [written],
            pattern: { type: 'string' },
        });
    });
});

/** The value written for one pattern under its bounds, seed after seed. */
function drawnUnder(schema: Record<string, unknown>): { const?: string; pattern?: string }[] {
    return Array.from(
        { length: 25 },
        (_, seed) => fixedForGeneration(schema, mulberry32(seed)) as { const?: string },
    );
}

describe('a pattern with a length', () => {
    it('draws within maxLength', () => {
        const drawn = drawnUnder({ type: 'string', pattern: '^[a-z0-9-]+$', maxLength: 10 });

        expect(drawn.filter((each) => !/^[a-z0-9-]{1,10}$/.test(each.const ?? ''))).toEqual([]);
    });

    it('draws up to minLength', () => {
        const drawn = drawnUnder({ type: 'string', pattern: '^[a-z]+$', minLength: 120 });

        expect(drawn.filter((each) => (each.const ?? '').length < 120)).toEqual([]);
    });

    it('keeps the first value drawn when no draw has the length asked', () => {
        const [drawn] = drawnUnder({ type: 'string', pattern: '^abc$', maxLength: 2 });

        expect(drawn?.const).toBe('abc');
    });

    it('draws the same value for the same seed', () => {
        const schema = { type: 'string', pattern: '^[a-z]+$', maxLength: 4 };

        expect(drawnUnder(schema)).toEqual(drawnUnder(schema));
    });

    it('leaves to the type a class it cannot read, instead of writing it as text', () => {
        const [drawn] = drawnUnder({ type: 'string', pattern: '^\\p{Lu}+$' });

        expect(drawn).toEqual({ type: 'string' });
    });
});
