import { describe, expect, it } from 'vitest';

import { nodeOf } from '../../src/schema-checker/checker-library.js';
import { withOwnPatterns } from '../../src/schema-checker/checker-patterns.js';

import { issuesOf } from '../support/issues-of.js';

describe('the patterns the checker runs', () => {
    /** Run whole, a lookahead keeps the linear engine out, and this text would never be answered. */
    it('answers in time a lookahead before a repetition of a repetition', () => {
        const hostile = `${'a'.repeat(100_000)}!`;
        const pattern = '^(?=a)(a+)+$';

        expect(issuesOf({ pattern, regexFlags: '' }, hostile)).toHaveLength(1);
        expect(
            issuesOf({ patternProperties: { [pattern]: false }, regexFlags: '' }, { [hostile]: 1 }),
        ).toEqual([]);
    });

    it('leaves to the library a schema it compiled no pattern of', () => {
        expect(issuesOf({ patternProperties: {} }, { a: 1 })).toEqual([]);
        expect(nodeOf({ type: 'string', pattern: '(', regexFlags: '' })).toEqual(
            expect.any(String),
        );
    });

    it('keeps a keyword that holds no pattern as it was', () => {
        const keyword = { id: 'type', keyword: 'type' };

        expect(withOwnPatterns([keyword])).toEqual([keyword]);
    });
});
