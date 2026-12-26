import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { AUTH, AUTH_OUTLINE } from '../../../src/mcp/auth-input.js';
import { BODY, BODY_OUTLINE } from '../../../src/mcp/body-schema.js';
import { LINE, LINES_OUTLINE } from '../../../src/mcp/line-schema.js';
import { outlinedList, outlinedObject } from '../../../src/mcp/outlined.js';

/** The part of a JSON schema that names what it takes. */
type Named = { properties?: object; const?: unknown; enum?: unknown[] };

/** Every field and every fixed value a JSON schema names, however deep. */
function vocabulary(node: unknown): string[] {
    if (typeof node !== 'object' || node === null) {
        return [];
    }

    const { properties = {}, const: only, enum: some = [] } = node as Named;
    const values = [only, ...some].filter((value) => typeof value === 'string');

    return [...Object.keys(properties), ...values, ...Object.values(node).flatMap(vocabulary)];
}

describe('a field told in one line', () => {
    it.each([
        ['an auth', AUTH_OUTLINE, AUTH.out],
        ['a line', LINES_OUTLINE, LINE],
        ['a body', `${BODY_OUTLINE} ${LINES_OUTLINE}`, BODY.out],
    ])('names every field and value %s takes', (_what, outline, schema) => {
        const words = vocabulary(z.toJSONSchema(schema, { io: 'input' }));

        expect(words.length).toBeGreaterThan(0);
        expect(words.filter((word) => !outline.includes(word))).toEqual([]);
    });

    it('is listed short and still checked whole, naming the field', () => {
        const one = outlinedObject('{a}', z.strictObject({ a: z.string() }));
        const many = outlinedList('[{a}]', z.array(z.strictObject({ a: z.string() })));
        const listed = z.toJSONSchema(z.strictObject({ one, many }), { io: 'input' });

        expect(listed.properties).toMatchObject({
            one: { type: 'object', description: '{a}' },
            many: { type: 'array', description: '[{a}]' },
        });
        expect(one.safeParse({ a: 1 }).error?.issues[0]?.path).toEqual(['a']);
        expect(many.safeParse([{ b: '1' }]).success).toBe(false);
    });
});
