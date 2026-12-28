import { beforeAll, describe, expect, it } from 'vitest';

import { compileSchema } from '../../src/compile-schema/compile-schema.js';
import { loadSchemaChecker } from '../../src/schema-checker/schema-checker.js';
import { schemaToValue } from '../../src/schema-to-value/schema-to-value.js';
import { validateValue } from '../../src/validate-value/validate-value.js';
import { refusedSamples } from '../support/refused-samples.js';

beforeAll(async () => {
    await loadSchemaChecker();
});

/** What the checker says against the samples of a schema, one for each of a few seeds. */
function refused(schema: object): unknown[] {
    const text = JSON.stringify(schema);
    const compiled = compileSchema(text);

    if (!compiled.ok) {
        throw new Error(`did not compile: ${text}`);
    }

    return [1, 2, 3, 4, 5].flatMap((seed) => {
        const value: unknown = JSON.parse(schemaToValue(text, { seed }));
        const issues = validateValue(compiled.schema, value) ?? [];

        return issues.length === 0 ? [] : [{ seed, value, issues }];
    });
}

const WORD = { type: 'string' };

/** An object that requires nothing: whatever it does not describe, it takes. */
function open(properties: object): object {
    return { type: 'object', properties };
}

const APART = [open({ r: WORD }), open({ s: WORD })];

/** A sample meets one branch of a `oneOf` and no other, or it does not meet the schema. */
describe('the sample of a choice of one', () => {
    it.each<[string, object]>([
        ['branches that require nothing', { oneOf: APART }],
        ['three of them', { oneOf: [...APART, open({ t: { type: 'integer' } })] }],
        [
            'one property of two types',
            { oneOf: [open({ v: WORD }), open({ v: { type: 'boolean' } })] },
        ],
        ['a branch that describes nothing', { oneOf: [{ type: 'object' }, open({ r: WORD })] }],
        ['under a property', { type: 'object', properties: { of: { oneOf: APART } } }],
        ['under the items of a list', { type: 'array', minItems: 2, items: { oneOf: APART } }],
        ['under a part of an allOf', { allOf: [open({ of: { oneOf: APART } })] }],
        [
            'branches by reference',
            {
                oneOf: [{ $ref: '#/$defs/r' }, { $ref: '#/$defs/s' }],
                $defs: { r: APART[0], s: APART[1] },
            },
        ],
        [
            'beside properties of its own',
            { type: 'object', required: ['id'], properties: { id: WORD }, oneOf: APART },
        ],
        [
            'inside the branch chosen',
            {
                oneOf: [
                    {
                        type: 'object',
                        required: ['k'],
                        properties: { k: { const: 1 }, of: { oneOf: APART } },
                    },
                    { type: 'string' },
                ],
            },
        ],
        ['numbers that overlap', { oneOf: [{ type: 'integer' }, { type: 'number' }] }],
        [
            'a choice already met, and what no schema describes, beside one that is not',
            {
                type: 'object',
                properties: {
                    met: { oneOf: [{ type: 'integer' }, { type: 'string' }] },
                    any: { $ref: '#/$defs/anything' },
                    list: { type: 'array', minItems: 1 },
                    of: { oneOf: APART },
                },
                $defs: { anything: true },
            },
        ],
    ])('meets it with %s', (_, schema) => {
        expect(refused(schema)).toEqual([]);
    });

    it('fills the branch it chose', () => {
        const value = JSON.parse(
            schemaToValue(JSON.stringify({ oneOf: APART }), { seed: 1 }),
        ) as object;

        expect(Object.values(value).some((held) => typeof held === 'string')).toBe(true);
    });

    /** Two branches that say the same are met together or not at all: there is no sample to give. */
    it.each([
        ['two objects', { oneOf: [open({ r: WORD }), open({ r: WORD })] }],
        ['two numbers', { oneOf: [{ type: 'integer' }, { type: 'integer' }] }],
        ['two that take anything', { oneOf: [true, true] }],
        ['two the checker cannot read', { oneOf: [{ pattern: '(' }, { type: 'nope' }] }],
    ])('answers with something where no value can meet it: %s', (_, choice) => {
        const schema = JSON.stringify(choice);

        expect(() => JSON.parse(schemaToValue(schema, { seed: 1 })) as unknown).not.toThrow();
    });
});

/** The engine picks one branch by chance: one that holds nothing must not be the sample. */
describe('the sample of a choice with a branch nothing meets', () => {
    const none = { oneOf: [{}, {}] };

    it.each<[string, object]>([
        ['of any', { anyOf: [none, { type: 'string', minLength: 2 }] }],
        ['of one', { oneOf: [{}, { type: 'string', pattern: '^$|^a$' }] }],
    ])('takes a value of the other branches, in a choice %s', (_name, schema) => {
        expect(refusedSamples(schema)).toEqual([]);
    });
});
