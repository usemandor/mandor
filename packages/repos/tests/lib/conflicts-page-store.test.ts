import { afterEach, describe, expect, it } from 'vitest';

import { conflictsPageStore } from '../../src/lib/conflicts-page-store.js';
import { detailOf, forgetPage, summaryOf } from '../support/conflict-fixtures.js';

const FIRST = summaryOf();
const SECOND = summaryOf({ id: 'bbbbbbbbbbbbbbbb', name: 'Health' });

function page() {
    return conflictsPageStore.getState();
}

afterEach(forgetPage);

describe('what the page of conflicts keeps (conflicts-page-store)', () => {
    it('keeps a file listed after it stops waiting, and refreshes the ones that still do', () => {
        page().see([FIRST, SECOND]);
        page().see([{ ...SECOND, open: 4 }]);

        expect(page().known).toEqual([FIRST, { ...SECOND, open: 4 }]);
    });

    it('stamps a pick with the question it was picked over, and takes it back', () => {
        page().remember(detailOf());
        page().choose(FIRST.id, ['url'], 'theirs');

        expect(page().picks[FIRST.id]).toEqual({ url: { pick: 'theirs', over: 's1' } });

        page().clear(FIRST.id, ['url']);

        expect(page().picks[FIRST.id]).toEqual({});
    });

    it('leaves a pick over an unread file without a stamp, so it answers nothing', () => {
        page().choose(FIRST.id, ['url'], 'ours');

        expect(page().picks[FIRST.id]).toEqual({ url: { pick: 'ours', over: '' } });
    });

    it('holds and lets go of an answer on its way', () => {
        page().hold(FIRST.id);

        expect(page().sent).toEqual([FIRST.id]);

        page().release(FIRST.id);

        expect(page().sent).toEqual([]);
    });

    it('forgets the answered files and keeps the picks of the ones that wait', () => {
        page().see([FIRST, SECOND]);
        page().remember(detailOf());
        page().choose(FIRST.id, ['url'], 'ours');
        page().choose(SECOND.id, ['url'], 'theirs');
        page().forget([SECOND]);

        expect(page().known).toEqual([SECOND]);
        expect(Object.keys(page().picks)).toEqual([SECOND.id]);
        expect(page().details).toEqual({});
    });
});
