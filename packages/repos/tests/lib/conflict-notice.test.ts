import { describe, expect, it } from 'vitest';

import { conflictNotice } from '../../src/lib/conflict-notice.js';
import { summaryOf } from '../support/conflict-fixtures.js';

const WORDS = {
    resolve: 'Resolve',
    named: (name: string) => `in ${name}`,
    unnamed: 'in a file',
    many: (count: number) => `${String(count)} files`,
};

describe('the one notice of an origin (conflict-notice)', () => {
    it('takes the place of the one before, by origin', () => {
        const notice = conflictNotice({ originId: 'team', waiting: [], name: '' }, WORDS);

        expect(notice).toMatchObject({ key: 'conflicts:team', replaces: true, title: 'in a file' });
    });

    it('says the name the push carried until the list has the file', () => {
        const notice = conflictNotice({ originId: null, waiting: [], name: 'Notes' }, WORDS);

        expect(notice.title).toBe('in Notes');
    });

    it('says how many when there are several', () => {
        const waiting = [summaryOf(), summaryOf({ id: 'b' })];
        const notice = conflictNotice({ originId: 'team', waiting, name: 'x' }, WORDS);

        expect(notice.title).toBe('2 files');
        expect(notice.action?.label).toBe('Resolve');
    });
});
