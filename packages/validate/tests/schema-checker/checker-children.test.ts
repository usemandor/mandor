import { describe, expect, it } from 'vitest';

import { withOwnChildren } from '../../src/schema-checker/checker-children.js';

import { issuesOf } from '../support/issues-of.js';

/** Whether the value is refused at all. */
function refused(schema: unknown, value: unknown): boolean {
    return issuesOf(schema, value).length > 0;
}

describe('what a keyword for another type evaluates', () => {
    it.each([
        { items: {} },
        { contains: {} },
        { prefixItems: [{}] },
        { allOf: [{ items: {} }] },
        { $defs: { list: { items: {} } }, $ref: '#/$defs/list' },
        { $schema: 'https://json-schema.org/draft/2019-09/schema', items: [{}] },
    ])('leaves the property of an object unevaluated beside %o', (schema) => {
        expect(refused({ ...schema, unevaluatedProperties: false }, { 0: 1 })).toBe(true);
    });

    it('holds the property of an object to the schema of the unevaluated ones', () => {
        const schema = { items: {}, unevaluatedProperties: { type: 'string' } };

        expect(refused(schema, { id: 0 })).toBe(true);
        expect(refused(schema, { id: 'a' })).toBe(false);
    });

    it.each([
        { properties: { 0: {} } },
        { additionalProperties: {} },
        { patternProperties: { '.': {} } },
    ])('leaves the item of an array unevaluated beside %o', (schema) => {
        expect(refused({ ...schema, unevaluatedItems: false }, [1])).toBe(true);
    });

    it.each([
        [{ items: {}, unevaluatedItems: false }, [1]],
        [{ allOf: [{ items: {} }], unevaluatedItems: false }, [1]],
        [{ allOf: [{ prefixItems: [{}] }], unevaluatedItems: false }, [1]],
        [{ allOf: [{ properties: { a: {} } }], unevaluatedProperties: false }, { a: 1 }],
        [{ allOf: [{ additionalProperties: {} }], unevaluatedProperties: false }, { a: 1 }],
    ])('still evaluates what %o describes', (schema, value) => {
        expect(refused(schema, value)).toBe(false);
    });

    it('keeps a keyword that finds no child as it was', () => {
        const keyword = { id: 'type', keyword: 'type' };

        expect(withOwnChildren([keyword])).toEqual([keyword]);
    });
});
