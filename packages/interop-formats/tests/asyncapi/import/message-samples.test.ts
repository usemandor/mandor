import type { InteropDocument } from '@mandor/interop-core';
import { compileSchema, validateValue } from '@mandor/validate';
import { describe, expect, it } from 'vitest';

import { payloadOf } from '../../../src/asyncapi/import/payload-of-message.js';

/** The body a message with this schema and no example of its own opens with. */
function sampleOf(schema: object): string {
    const document: InteropDocument = {
        name: 'Muestras',
        sourceId: '',
        servers: [],
        security: {},
        channels: [],
        operations: [],
        defaultSecurity: [],
        payloadSchemas: { m: { text: JSON.stringify(schema), extras: {} } },
        notes: [],
        extras: {},
    };

    return payloadOf({ examples: [], extras: {}, payloadSchema: 'm' }, document);
}

/** What the checker the app marks a body with says against the sample of a schema. */
function refusalsOf(schema: object): unknown {
    const compiled = compileSchema(JSON.stringify(schema));

    if (!compiled.ok) {
        return compiled;
    }

    const refused = validateValue(compiled.schema, JSON.parse(sampleOf(schema))) ?? 'unchecked';

    return refused.length === 0 ? [] : { schema, sample: sampleOf(schema), refused };
}

const whole = { type: 'integer' };

const CASES: Record<string, object> = {
    'a ceiling under zero': { type: 'integer', maximum: -5 },
    'a multiple': { type: 'integer', multipleOf: 7, minimum: 100 },
    'a floor that is not met and falls between two integers': {
        type: 'integer',
        exclusiveMinimum: 1.5,
    },
    'a list that may not repeat': {
        type: 'array',
        uniqueItems: true,
        minItems: 3,
        items: { type: 'string' },
    },
    'a tuple': { type: 'array', prefixItems: [whole, { type: 'boolean' }], minItems: 2 },
    'a required key no property describes': { type: 'object', required: ['x', 'y'] },
    'a condition': {
        type: 'object',
        required: ['t'],
        properties: { t: { const: 'a' }, n: whole },
        if: { properties: { t: { const: 'a' } } },
        then: { required: ['n'] },
    },
    'a short text': { type: 'string', maxLength: 3 },
    'a pattern': { type: 'string', pattern: '^[A-Z]{3}-\\d{4}$' },
    'a duration': { type: 'string', format: 'duration' },
};

/** Written in the schema, so no invention of ours stands in its place. */
const WRITTEN: [string, object, unknown][] = [
    ['const', { type: 'string', const: 'fijo', default: 'otro' }, 'fijo'],
    ['default', { type: 'string', default: 'mundo' }, 'mundo'],
    ['examples', { type: 'string', examples: ['hola'] }, 'hola'],
    ['example', { type: 'string', example: 'hola' }, 'hola'],
    ['enum', { enum: ['solo'] }, 'solo'],
    ['a stated null', { type: ['string', 'null'], default: null }, null],
    ['an example of the whole', { type: 'object', examples: [{ a: 'raiz' }] }, { a: 'raiz' }],
];

describe('the sample of a message that ships none', () => {
    it.each(Object.entries(CASES))('meets its schema: %s', (_, schema) => {
        expect(refusalsOf(schema)).toEqual([]);
    });

    it('writes the items of a tuple of draft 7 in their places', () => {
        const sample = sampleOf({ type: 'array', items: [whole, { type: 'boolean' }] });

        expect(JSON.parse(sample)).toEqual([expect.any(Number), expect.any(Boolean)]);
    });

    it.each(WRITTEN)('takes what the schema writes in %s', (_, schema, written) => {
        expect(JSON.parse(sampleOf(schema))).toEqual(written);
    });

    it('is the same sample each time the document is read', () => {
        const schema = { type: 'object', properties: { id: { type: 'string' }, n: whole } };

        expect(sampleOf(schema)).toBe(sampleOf(schema));
    });

    it('opens empty where the floors of the schema would fill the memory', () => {
        const list = (items: object): object => ({ type: 'array', minItems: 64, items });

        expect(sampleOf(list(list(list(whole))))).toBe('{}');
    });

    it('meets any schema of a thousand drawn at random from a fixed seed', () => {
        const draw = seeded(41);
        const refused = Array.from({ length: 1000 }, () => refusalsOf(schemaOf(draw, 0))).filter(
            (each) => !Array.isArray(each),
        );

        expect(refused).toEqual([]);
    });
});

type Draw = (most: number) => number;

/** Park and Miller: the same whole numbers, from zero to `most`, on every machine. */
function seeded(seed: number): Draw {
    let state = seed;

    return (most) => {
        state = (state * 48_271) % 2_147_483_647;

        return state % (most + 1);
    };
}

const FORMATS = ['date', 'date-time', 'time', 'email', 'uuid', 'uri', 'hostname', 'ipv4', 'ipv6'];
const PATTERNS = ['^[A-Z]{3}-\\d{4}$', '^\\d+$', '^(a|b){2,4}$', '^[a-z0-9_]{5}$'];

function pick<T>(draw: Draw, list: readonly T[]): T {
    return list[draw(list.length - 1)] as T;
}

/** A keyword of a schema, written half the times. */
function maybe(draw: Draw, keyword: object): object {
    return draw(1) === 0 ? keyword : {};
}

function textOf(draw: Draw): object {
    const least = draw(20);

    return pick<object>(draw, [
        { type: 'string', format: pick(draw, [...FORMATS, 'duration', 'byte']) },
        { type: 'string', pattern: pick(draw, PATTERNS) },
        {
            type: 'string',
            ...maybe(draw, { minLength: least }),
            ...maybe(draw, { maxLength: least + 1 + draw(20) }),
        },
    ]);
}

function numberOf(draw: Draw): object {
    const low = draw(2000) - 1000;
    const high = low + 20 + draw(500);

    return {
        type: pick(draw, ['integer', 'number']),
        ...maybe(draw, pick<object>(draw, [{ minimum: low }, { exclusiveMinimum: low + 0.5 }])),
        ...maybe(draw, pick<object>(draw, [{ maximum: high }, { exclusiveMaximum: high }])),
        ...maybe(draw, maybe(draw, { multipleOf: pick(draw, [2, 3, 5, 10]) })),
    };
}

function listOf(draw: Draw, depth: number): object {
    const least = draw(3);

    return pick<object>(draw, [
        {
            type: 'array',
            items: schemaOf(draw, depth),
            ...maybe(draw, { minItems: least }),
            ...maybe(draw, { maxItems: least + draw(3) }),
        },
        { type: 'array', prefixItems: [schemaOf(draw, depth), schemaOf(draw, depth)] },
        { type: 'array', uniqueItems: true, minItems: least, items: textOf(draw) },
    ]);
}

function objectOf(draw: Draw, depth: number): object {
    const properties = Object.fromEntries(
        Array.from({ length: draw(4) }, (_, index) => [`p${String(index)}`, schemaOf(draw, depth)]),
    );

    return pick<object>(draw, [
        {
            type: 'object',
            properties,
            ...maybe(draw, { required: Object.keys(properties).slice(0, 1) }),
            ...maybe(draw, { additionalProperties: false }),
        },
        { type: 'object', required: ['x', 'y'] },
        { allOf: [{ required: ['a'], properties: { a: textOf(draw) } }, { type: 'object' }] },
        {
            type: 'object',
            required: ['t'],
            properties: { t: { enum: ['a', 'b'] }, n: numberOf(draw) },
            if: { properties: { t: { const: 'a' } } },
            then: { required: ['n'] },
        },
    ]);
}

const LEAVES: readonly ((draw: Draw) => object)[] = [
    textOf,
    numberOf,
    () => ({ type: 'boolean' }),
    () => ({ type: 'null' }),
    () => ({ enum: ['uno', 'dos', 'tres'] }),
    (draw) => ({ const: pick(draw, ['fijo', 7, true, null]) }),
    () => ({ oneOf: [{ type: 'string' }, { type: 'integer' }] }),
];

function schemaOf(draw: Draw, depth: number): object {
    if (depth > 2 || draw(2) === 0) {
        return pick(draw, LEAVES)(draw);
    }

    return pick(draw, [listOf, objectOf])(draw, depth + 1);
}
