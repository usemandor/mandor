import { describe, expect, it } from 'vitest';

import { judgementRank } from '../../src/request/judgement-rank.js';

describe('which example speaks for an answer (judgementRank)', () => {
    it('puts a kept one first, then an unjudged one, then the fewest differences', () => {
        const ranked = [3, 'unchecked' as const, 1, 'kept' as const].toSorted(
            (one, other) => judgementRank(one) - judgementRank(other),
        );

        expect(ranked).toEqual(['kept', 'unchecked', 1, 3]);
    });
});
