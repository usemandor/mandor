import { describe, expect, it } from 'vitest';

import { lineDiff } from '../../src/parts/line-diff.js';

describe('the runs where two texts differ', () => {
    it('says where each run sits on both sides', () => {
        expect(lineDiff(['a', 'b', 'c', 'd'], ['a', 'x', 'c', 'd', 'e'])).toEqual([
            { before: [1, 1], after: [1, 1] },
            { before: [4, 0], after: [4, 1] },
        ]);
    });

    it('matches only what lies between the shared ends of a long file of repeated lines', () => {
        const before = Array.from({ length: 6000 }, () => '},');
        const after = [...before];

        after[3000] = 'x';

        expect(lineDiff(before, after)).toEqual([{ before: [3000, 1], after: [3000, 1] }]);
    });

    it('gives one run, without matching, when what differs repeats past the budget', () => {
        const middle = Array.from({ length: 1100 }, () => '}');

        expect(lineDiff(['a', ...middle, 'b'], ['c', ...middle, 'd'])).toEqual([
            { before: [0, 1102], after: [0, 1102] },
        ]);
    });
});
