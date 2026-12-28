// `checker-refs.ts`: the library drops the reference from a node it reduced and keeps the check
// that follows it, which then comes back to the same node for ever; and it takes what hangs
// right under the top of a schema for a document of its own, whose pointers then count there.
import { beforeAll, describe, expect, it } from 'vitest';

import { loadSchemaChecker } from '../../src/index.js';
import { issuesOf } from '../support/issues-of.js';

beforeAll(async () => {
    await loadSchemaChecker();
});

const EXTRAS = {
    additionalProperties: { $ref: '#/$defs/id' },
    unevaluatedProperties: false,
};

const SCHEMAS = [
    ['on its own', EXTRAS],
    ['inside allOf', { allOf: [EXTRAS] }],
    ['in 2019-09', { $schema: 'https://json-schema.org/draft/2019-09/schema', ...EXTRAS }],
] as const;

describe('a key judged by a reference beside unevaluatedProperties', () => {
    it.each(SCHEMAS)('is judged %s', (_, schema) => {
        const whole = { ...schema, $defs: { id: { type: 'integer' } } };

        expect(issuesOf(whole, { id: 1 })).toEqual([]);
        expect(issuesOf(whole, { id: 'x' })).toContainEqual(
            expect.objectContaining({ path: '/id', keyword: 'type' }),
        );
    });
});

const TOP = { type: 'number' };
const MODEL = { $defs: { X: { type: 'string' } }, properties: { p: { $ref: '#/$defs/X' } } };
const USES_MODEL = { a: { $ref: '#/$defs/A' } };

describe('a pointer from the top of a schema that a part of it spells too', () => {
    it.each([
        ['listed before', { properties: USES_MODEL, $defs: { A: MODEL, X: TOP } }],
        ['listed after', { properties: USES_MODEL, $defs: { X: TOP, A: MODEL } }],
    ])('reads the definition of the top, whether it is %s the model', (_, schema) => {
        expect(issuesOf(schema, { a: { p: 3 } })).toEqual([]);

        const issues = issuesOf(schema, { a: { p: 'a' } });

        expect(issues).toHaveLength(1);
        expect(issues[0]).toMatchObject({ path: '/a/p', keyword: 'type' });
        expect(issues[0]?.schemaPath).toMatch(/^#?\/?\$defs\/X\/type$/u);
    });

    it('reads the property of the top, not the one of a definition', () => {
        const schema = {
            properties: { id: { type: 'integer' }, same: { $ref: '#/properties/id' } },
            $defs: { A: { properties: { id: { type: 'string' } } } },
        };

        expect(issuesOf(schema, { same: 1 })).toEqual([]);
        expect(issuesOf(schema, { same: 'x' })).toContainEqual(
            expect.objectContaining({ path: '/same', keyword: 'type' }),
        );
    });
});
