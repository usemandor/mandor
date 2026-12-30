import { describe, expect, it } from 'vitest';

import { firstViolation } from '../../../../../../src/renderer/features/requests/lib/compare/first-violation.js';
import { httpResponseWith, textBody } from '../../../../support/http-response.js';

const SCHEMA = JSON.stringify({
    properties: { data: { properties: { expire: { type: 'number' } }, type: 'object' } },
    type: 'object',
});

/**
 * A recursive reference to itself is not seen before the checker runs out of stack, and each level
 * under it is stack the checker spends without a slow turn of the loop.
 */
const NEVER_ENDS = `{"$schema":"https://json-schema.org/draft/2019-09/schema","allOf":[${'{"allOf":['.repeat(20)}{"$recursiveRef":"#"}${']}'.repeat(20)}]}`;

function answer(body: string) {
    return httpResponseWith({ body: textBody(body) });
}

describe('the first rule an answer still breaks (firstViolation)', () => {
    it('hands the rule over with the path of the value, written as the editor writes it', () => {
        expect(firstViolation(SCHEMA, answer('{"data":{"expire":"soon"}}'))).toMatchObject({
            path: '$.data.expire',
            rule: { keyword: 'type', path: '/data/expire' },
        });
    });

    it('reads back a key that holds a slash, instead of the escapes of its pointer', () => {
        const paths = JSON.stringify({
            properties: { paths: { properties: { '/users': { type: 'number' } } } },
        });

        expect(firstViolation(paths, answer('{"paths":{"/users":"x"}}'))).toMatchObject({
            path: '$.paths["/users"]',
        });
    });

    it('names the root as $', () => {
        const required = JSON.stringify({ required: ['id'], type: 'object' });

        expect(firstViolation(required, answer('{}'))).toMatchObject({
            path: '$',
            rule: { keyword: 'required', params: { property: 'id' } },
        });
    });

    it('says the answer went unchecked instead of finding it keeps the schema', () => {
        expect(firstViolation(NEVER_ENDS, answer('{}'))).toBe('unchecked');
    });

    it('finds nothing when the answer keeps the schema, or there is no schema', () => {
        expect(firstViolation(SCHEMA, answer('{"data":{"expire":3}}'))).toBeUndefined();
        expect(firstViolation(undefined, answer('{}'))).toBeUndefined();
    });
});
