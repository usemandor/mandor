// `self-reference.ts`: a schema that applies itself to the same value never ends being applied,
// and one that does it a level down is how a tree is written.
import { beforeAll, describe, expect, it } from 'vitest';

import { compileSchema, loadSchemaChecker, validateValue } from '../../src/index.js';

beforeAll(async () => {
    await loadSchemaChecker();
});

const ENDLESS = {
    itself: { $ref: '#' },
    'a definition that is itself': { $ref: '#/$defs/a', $defs: { a: { $ref: '#/$defs/a' } } },
    'two definitions that are each other': {
        $ref: '#/$defs/a',
        $defs: { a: { $ref: '#/$defs/b' }, b: { $ref: '#/$defs/a' } },
    },
    'a branch of allOf': { allOf: [{ $ref: '#' }] },
    'a branch of anyOf': { anyOf: [{ type: 'string' }, { $ref: '#' }] },
    'a not': { not: { $ref: '#' } },
    'a condition': { if: { type: 'object' }, then: { $ref: '#' } },
    'a property that loops on its own': {
        properties: { a: { $ref: '#/$defs/b' } },
        $defs: { b: { oneOf: [{ $ref: '#/$defs/b' }] } },
    },
    'an anchor': { $ref: '#node', $defs: { a: { $anchor: 'node', allOf: [{ $ref: '#node' }] } } },
    'its own $id': { $id: 'https://example.com/tree', $ref: 'https://example.com/tree' },
    'two ids read against another': {
        $ref: 'https://example.com/dir/a',
        $defs: {
            a: { $id: 'https://example.com/dir/a', $ref: 'b' },
            b: { $id: 'https://example.com/dir/b', $ref: 'a' },
        },
    },
    'the $id of a definition': {
        $ref: 'urn:a',
        $defs: { a: { $id: 'urn:a', allOf: [{ $ref: 'urn:a' }] } },
    },
};

const RECURSIVE = {
    'a property': { type: 'object', properties: { child: { $ref: '#' } } },
    'the items of a list': { type: 'array', items: { $ref: '#' } },
    'any other property': { type: 'object', additionalProperties: { $ref: '#' } },
    'two definitions a property apart': {
        $ref: '#/$defs/a',
        $defs: {
            a: { type: 'object', properties: { b: { $ref: '#/$defs/b' } } },
            b: { type: 'object', allOf: [{ $ref: '#/$defs/c' }] },
            c: { properties: { a: { $ref: '#/$defs/a' } } },
        },
    },
    'a definition nothing uses': { type: 'object', $defs: { a: { $ref: '#/$defs/a' } } },
    'data that reads like a reference': { const: { $ref: '#' } },
};

describe('a schema that refers to itself', () => {
    it.each(Object.entries(ENDLESS))('cannot be read when it is %s', (_, schema) => {
        expect(compileSchema(JSON.stringify(schema))).toEqual({
            ok: false,
            message: expect.stringContaining('refers to itself') as string,
        });
    });

    it.each(Object.entries(RECURSIVE))('is read when it recurs through %s', (_, schema) => {
        const compiled = compileSchema(JSON.stringify(schema));

        expect(compiled.ok).toBe(true);
    });

    it('judges a value as deep as it goes', () => {
        const compiled = compileSchema(
            JSON.stringify({
                type: 'object',
                properties: { id: { type: 'integer' }, child: { $ref: '#' } },
            }),
        );
        const issues = compiled.ok
            ? validateValue(compiled.schema, { child: { child: { id: 'x' } } })
            : [];

        expect(issues?.map(({ path }) => path)).toEqual(['/child/child/id']);
    });
});
