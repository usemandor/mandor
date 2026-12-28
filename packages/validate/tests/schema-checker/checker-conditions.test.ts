// `checker-conditions.ts`: the library forgets that an `if` which passes and writes
// `additionalProperties` has evaluated every key.
import { beforeAll, describe, expect, it } from 'vitest';

import { loadSchemaChecker } from '../../src/index.js';
import { issuesOf } from '../support/issues-of.js';

beforeAll(async () => {
    await loadSchemaChecker();
});

const IDS = { if: { additionalProperties: { type: 'integer' } }, unevaluatedProperties: false };

const SCHEMAS = [
    ['alone', IDS],
    ['with then', { ...IDS, then: {} }],
    ['with else', { ...IDS, else: {} }],
    ['inside allOf', { allOf: [{ if: IDS.if }], unevaluatedProperties: false }],
    ['beside a schema for the rest', { ...IDS, unevaluatedProperties: { type: 'string' } }],
] as const;

describe('the keys a passing if evaluates', () => {
    it.each(SCHEMAS)('are not unevaluated: %s', (_, schema) => {
        expect(issuesOf(schema, { id: 1 })).toEqual([]);
    });

    it.each(SCHEMAS.slice(0, 4))('are when it does not pass: %s', (_, schema) => {
        expect(issuesOf(schema, { id: true })).not.toEqual([]);
    });
});
