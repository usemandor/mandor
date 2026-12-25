import { describe, expect, it } from 'vitest';

import { groupMark } from '../../src/import/lib/group-mark.js';

describe('how much of a group is in (group-mark)', () => {
    it.each([
        [[], 'all'],
        [['a', 'b'], 'none'],
        [['a'], 'some'],
    ])('reads %j out as %s', (out, mark) => {
        expect(groupMark(['a', 'b'], new Set(out))).toBe(mark);
    });
});
