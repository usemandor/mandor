import { describe, expect, it } from 'vitest';

import { standingPicks } from '../../src/lib/standing-picks.js';
import { detailOf } from '../support/conflict-fixtures.js';

describe('the picks that still answer a file (standing-picks)', () => {
    it('keeps a pick made over the question the file asks now', () => {
        expect(standingPicks(detailOf(), { url: { pick: 'ours', over: 's1' } })).toEqual({
            picks: { url: 'ours' },
            seen: { url: 's1' },
        });
    });

    it('drops one made over another text, and says nothing for an unread file', () => {
        const stale = { url: { pick: 'ours', over: 'old' } } as const;

        expect(standingPicks(detailOf(), stale)).toEqual({ picks: {}, seen: {} });
        expect(standingPicks(undefined, stale)).toEqual({ picks: {}, seen: {} });
    });
});
