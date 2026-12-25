import { describe, expect, it } from 'vitest';

import {
    MAX_NESTING,
    nestsTooDeep,
    valueNestsTooDeep,
} from '../../src/json-nesting/json-nesting.js';

function nested(depth: number): string {
    return `${'['.repeat(depth)}${']'.repeat(depth)}`;
}

describe('how deep a document nests', () => {
    it('takes what reaches the ceiling and refuses what passes it', () => {
        expect(nestsTooDeep(nested(MAX_NESTING))).toBe(false);
        expect(nestsTooDeep(nested(MAX_NESTING + 1))).toBe(true);
        expect(nestsTooDeep(`${'{"a":'.repeat(20_000)}1${'}'.repeat(20_000)}`)).toBe(true);
    });

    it('counts no bracket written inside a string or a comment', () => {
        const brackets = '[{'.repeat(MAX_NESTING);

        expect(nestsTooDeep(`{"a\\"${brackets}": "${brackets}"}`)).toBe(false);
        expect(nestsTooDeep(`{ // ${brackets}\n /* ${brackets}\n ${brackets} */ }`)).toBe(false);
    });

    it('counts side by side values once each', () => {
        expect(nestsTooDeep(`[${'[],'.repeat(1_000)}{}]`)).toBe(false);
    });
});

/** A value as parsing gives it: the same levels its text opens. */
describe('how deep a value nests', () => {
    it('has the ceiling the text has', () => {
        expect(valueNestsTooDeep(JSON.parse(nested(MAX_NESTING)))).toBe(false);
        expect(valueNestsTooDeep(JSON.parse(nested(MAX_NESTING + 1)))).toBe(true);
        expect(
            valueNestsTooDeep(JSON.parse(`${'{"a":'.repeat(20_000)}1${'}'.repeat(20_000)}`)),
        ).toBe(true);
    });

    it('counts side by side values once each, and nothing for a plain one', () => {
        expect(valueNestsTooDeep(Array.from({ length: 1_000 }, () => ({ a: [null, 'x'] })))).toBe(
            false,
        );
        expect(valueNestsTooDeep('[[[')).toBe(false);
    });
});
