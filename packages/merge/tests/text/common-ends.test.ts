import { describe, expect, it } from 'vitest';

import { commonEnds } from '../../src/text/common-ends.js';

describe('what texts share at their ends', () => {
    it('counts the start and then the end, never the same line twice', () => {
        expect(
            commonEnds([
                ['a', 'b', 'c'],
                ['a', 'x', 'c'],
                ['a', 'c'],
            ]),
        ).toEqual({
            head: 1,
            tail: 1,
        });
        expect(
            commonEnds([
                ['a', 'a'],
                ['a', 'a', 'a'],
            ]),
        ).toEqual({ head: 2, tail: 0 });
    });
});
