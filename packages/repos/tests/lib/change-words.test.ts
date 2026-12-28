import { describe, expect, it } from 'vitest';

import { timelineOf } from '../../src/lib/change-days.js';
import { wayOfChange, wayOfFile } from '../../src/lib/change-way.js';
import { momentOf } from '../../src/lib/change-when.js';
import { isBareHistory } from '../../src/lib/bare-history.js';
import { changeOf, fileOf, titleOf } from '../support/change-fixtures.js';

const NOW = new Date(2026, 9, 7, 12, 0, 0);

function at(day: number, hour: number): string {
    return new Date(2026, 9, day, hour).toISOString();
}

describe('how the history says its changes', () => {
    it('puts the changes under the day each was made in', () => {
        const entries = timelineOf(
            [
                changeOf({ id: 'one', at: at(7, 9) }),
                changeOf({ id: 'two', at: at(7, 8) }),
                changeOf({ id: 'three', at: at(6, 23) }),
                changeOf({ id: 'four', at: at(1, 10) }),
            ],
            NOW,
            'en',
        );

        expect(entries.map((each) => (each.kind === 'day' ? each.near : each.key))).toEqual([
            'today',
            'one',
            'two',
            'yesterday',
            'three',
            null,
            'four',
        ]);
    });

    it('says a change of under a minute was made just now', () => {
        expect(momentOf(new Date(NOW.getTime() - 20_000).toISOString(), NOW, 'en').key).toBe(
            'justNow',
        );
        expect(momentOf(at(7, 9), NOW, 'en').key).toBe('todayAt');
    });

    it('restores what was taken out and reverts what was written', () => {
        expect(wayOfChange(titleOf({ verb: 'delete' }))).toBe('restore');
        expect(wayOfChange(titleOf({ verb: 'empty' }))).toBe('restore');
        expect(wayOfChange(titleOf({ verb: 'create' }))).toBe('revert');
        expect(wayOfFile(fileOf({ mark: 'deleted' }))).toBe('restore');
        expect(wayOfFile(fileOf({ mark: 'added' }))).toBe('revert');
    });

    it('calls a history bare only once it was read and held nothing', () => {
        const list = { rows: [], pending: null, more: () => undefined, retry: () => undefined };

        expect(isBareHistory({ ...list, status: 'ready' })).toBe(true);
        expect(isBareHistory({ ...list, status: 'reading' })).toBe(false);
    });
});
