// `reached-models.ts`: what a schema takes of the models it calls, and which of them it cannot
// judge by: the one that is not there, the one nobody can read and the one of another draft.
import { beforeAll, describe, expect, it } from 'vitest';

import { compileSchema } from '../../src/compile-schema/compile-schema.js';
import { resolvedSchema } from '../../src/named-schemas/resolved-schema.js';
import { uncheckedReason } from '../../src/named-schemas/unchecked-model.js';
import { loadSchemaChecker } from '../../src/schema-checker/schema-checker.js';
import { validateValue } from '../../src/validate-value/validate-value.js';

const DRAFT_07 = 'http://json-schema.org/draft-07/schema#';
const DRAFT_2020 = 'https://json-schema.org/draft/2020-12/schema';

/** A list whose first item is a number and the rest texts, as each draft writes it. */
const TUPLE_07 = {
    $schema: DRAFT_07,
    type: 'array',
    items: [{ type: 'integer' }],
    additionalItems: { type: 'string' },
};
const TUPLE_2020 = {
    $schema: DRAFT_2020,
    type: 'array',
    prefixItems: [{ type: 'integer' }],
    items: { type: 'string' },
};

beforeAll(async () => {
    await loadSchemaChecker();
});

/** What the value is refused at, and the models it could not be judged by. */
function judged(schema: unknown, models: Record<string, unknown>, value: unknown) {
    const written = Object.entries(models).map(
        ([name, model]) => [name, JSON.stringify(model)] as const,
    );
    const { text, unchecked } = resolvedSchema(JSON.stringify(schema), new Map(written));
    const compiled = compileSchema(text);

    if (!compiled.ok) {
        throw new Error(JSON.stringify(compiled));
    }

    const refused = validateValue(compiled.schema, value)?.map((issue) => issue.path);

    return { refused, unchecked };
}

const LIST = { properties: { p: { $ref: 'Q' } } };

describe('a schema that declares no draft', () => {
    it.each([
        ['draft-07', TUPLE_07],
        ['2020-12', TUPLE_2020],
    ])('takes the one of its models, here %s', (_, Q) => {
        expect(judged(LIST, { Q }, { p: [1, 'a'] })).toEqual({ refused: [], unchecked: [] });
        expect(judged(LIST, { Q }, { p: ['a', 2] }).refused?.sort()).toEqual(['/p/0', '/p/1']);
    });

    it('still reads what stands beside a reference, as its own draft reads it', () => {
        const schema = { properties: { p: { $ref: 'Q', required: ['k'] } } };
        const models = { Q: { $schema: DRAFT_07, type: 'object' } };

        expect(judged(schema, models, { p: {} }).refused).toEqual(['/p']);
    });

    it('judges by the first of two drafts and tells of the other', () => {
        const schema = { properties: { p: { $ref: 'Q' }, r: { $ref: 'R' } } };

        expect(judged(schema, { Q: TUPLE_07, R: TUPLE_2020 }, { p: ['a'], r: ['a'] })).toEqual({
            refused: ['/p/0'],
            unchecked: [{ name: 'R', why: 'draft', written: '2020-12', judged: 'draft-07' }],
        });
    });

    it('takes a model that declares none with the rest', () => {
        const Q = { type: 'string' };
        const R = { $schema: DRAFT_2020, type: 'integer' };
        const schema = { properties: { q: { $ref: 'Q' }, r: { $ref: 'R' } } };

        expect(judged(schema, { Q, R }, { q: 1, r: 'a' })).toEqual({
            refused: ['/q', '/r'],
            unchecked: [],
        });
    });
});

describe('a model of another draft than the schema declares', () => {
    it.each([
        [DRAFT_07, TUPLE_2020, '2020-12', 'draft-07'],
        [DRAFT_2020, TUPLE_07, 'draft-07', '2020-12'],
    ])('is not judged by, under %s', ($schema, Q, written, under) => {
        // What the schema itself asks is still asked.
        const schema = { $schema, ...LIST, required: ['z'] };

        expect(judged(schema, { Q }, { p: [1, 'a'] })).toEqual({
            refused: [''],
            unchecked: [{ name: 'Q', why: 'draft', written, judged: under }],
        });
    });

    it('is the same draft however its address is written', () => {
        const schema = { $schema: DRAFT_07, ...LIST };
        const Q = { $schema: 'https://json-schema.org/draft-07/schema', type: 'integer' };

        expect(judged(schema, { Q }, { p: 'a' })).toEqual({ refused: ['/p'], unchecked: [] });
    });
});

describe('a model that cannot be read', () => {
    it.each(['', '  ', '{ "type": ', '[1]', '"text"'])('is told apart when it is %j', (text) => {
        const { unchecked } = resolvedSchema('{"$ref":"Q"}', new Map([['Q', text]]));

        expect(unchecked).toEqual([{ name: 'Q', why: 'unreadable' }]);
    });

    it('is not one that is not there', () => {
        expect(resolvedSchema('{"$ref":"Q"}', new Map()).unchecked).toEqual([
            { name: 'Q', why: 'missing' },
        ]);
    });
});

describe('why a model was not judged by', () => {
    it.each([
        [{ name: 'Q', why: 'missing' as const }, 'no model is called that'],
        [{ name: 'Q', why: 'unreadable' as const }, 'it cannot be read as a schema'],
        [
            { name: 'Q', why: 'draft' as const, written: 'draft-07', judged: '2020-12' },
            'it is written for draft-07 and the schema for 2020-12',
        ],
    ])('is said of %j', (model, reason) => {
        expect(uncheckedReason(model)).toBe(reason);
    });
});

describe('a model named like a key of every object', () => {
    it.each(['__proto__', 'constructor'])('is judged by, as %s', (name) => {
        const models = new Map([[name, '{"type": "integer"}']]);
        const { text } = resolvedSchema(JSON.stringify({ $ref: name }), models);
        const compiled = compileSchema(text);

        expect(compiled.ok && validateValue(compiled.schema, 'a')).toMatchObject([{ path: '' }]);
        expect(compiled.ok && validateValue(compiled.schema, 1)).toEqual([]);
    });
});
