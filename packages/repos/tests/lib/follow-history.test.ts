import { type ChangeList, failure, success } from '@mandor/ipc';
import { bridge } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { changesPageStore } from '../../src/lib/changes-page-store.js';
import { type FollowedHistory, followHistory } from '../../src/lib/follow-history.js';
import { changeOf } from '../support/change-fixtures.js';

const TEAM = { id: 'team', show: 'all', query: '' } as const;
const REST = { head: 'row 0', skip: 100 };

/** A first page as full as one is asked for, so it is not read further on its own. */
const FULL: ChangeList = {
    changes: Array.from({ length: 100 }, (_, at) => changeOf({ id: `row ${String(at)}` })),
    next: REST,
    pending: null,
};

let followed: FollowedHistory | undefined;

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    followed?.stop();
    followed = undefined;
    vi.useRealTimers();
    vi.restoreAllMocks();
    changesPageStore.getState().reset();
});

function pageOf(id: string): ChangeList {
    return { changes: [changeOf({ id })], next: null, pending: null };
}

function shown(): string[] | undefined {
    return changesPageStore.getState().list?.value?.changes.map(({ id }) => id);
}

describe('a history kept read in the store of the page', () => {
    it('is read after the wait, and never when it is let go before', async () => {
        const list = vi.spyOn(bridge.changes, 'list').mockResolvedValue(success(pageOf('one')));

        followHistory(TEAM, 200).stop();
        await vi.advanceTimersByTimeAsync(1000);
        expect(list).not.toHaveBeenCalled();

        followed = followHistory(TEAM, 200);
        await vi.advanceTimersByTimeAsync(199);
        expect(list).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(shown()).toEqual(['one']);
    });

    it('joins the next page on, and asks for none after the last', async () => {
        const list = vi
            .spyOn(bridge.changes, 'list')
            .mockResolvedValueOnce(success(FULL))
            .mockResolvedValue(success(pageOf('older')));

        followed = followHistory(TEAM, 0);
        await vi.advanceTimersByTimeAsync(0);
        list.mockClear();
        followed.more();
        await vi.advanceTimersByTimeAsync(0);

        expect(list).toHaveBeenCalledExactlyOnceWith({ ...TEAM, limit: 100, from: REST });
        expect(shown()).toHaveLength(101);
        expect(shown()?.at(-1)).toBe('older');

        followed.more();
        await vi.advanceTimersByTimeAsync(0);
        expect(list).toHaveBeenCalledOnce();
    });

    it('is held as failed when it cannot be read, and read again once it moves', async () => {
        vi.spyOn(bridge.changes, 'list')
            .mockResolvedValueOnce(failure('unknown', 'no history'))
            .mockResolvedValue(success(pageOf('one')));

        followed = followHistory(TEAM, 0);
        await vi.advanceTimersByTimeAsync(0);
        expect(changesPageStore.getState().list).toMatchObject({ of: 'team', value: null });

        changesPageStore.getState().moved();
        await vi.advanceTimersByTimeAsync(0);
        expect(shown()).toEqual(['one']);
    });
});
