import { success, type ChangeList } from '@mandor/ipc';
import { bridge } from '@mandor/shell';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useChangeList } from '../src/hooks/useChangeList.js';
import { changesPageStore } from '../src/lib/changes-page-store.js';
import { changeOf, forgetChanges } from './support/change-fixtures.js';

const HEAD = { head: 'a1b2c3d4e5f6a7b8c9d0a1b2c3d4e5f6a7b8c9d0', skip: 1 };
const FIRST: ChangeList = { changes: [changeOf({ id: 'one' })], next: HEAD, pending: null };
const SECOND: ChangeList = { changes: [changeOf({ id: 'two' })], next: null, pending: null };

beforeEach(() => {
    vi.restoreAllMocks();
});

afterEach(() => {
    cleanup();
    forgetChanges();
});

describe('the history a page at a time (useChangeList)', () => {
    it('adds the next page under the first, and asks for none past the end', async () => {
        const list = vi
            .spyOn(bridge.changes, 'list')
            .mockImplementation(({ from }) =>
                Promise.resolve(success(from === undefined ? FIRST : SECOND)),
            );
        const hook = renderHook(() => useChangeList('team'));

        await act(async () => {
            await vi.waitFor(() => {
                expect(list).toHaveBeenCalled();
            });
        });
        act(() => {
            hook.result.current.more();
        });
        await act(() => Promise.resolve());

        expect(hook.result.current.rows.map((row) => row.id)).toEqual(['one', 'two']);
        act(() => {
            hook.result.current.more();
        });
        await act(() => Promise.resolve());
        expect(list).toHaveBeenCalledTimes(2);
    });

    it('reads again, as far as it had read, when something was taken back', async () => {
        const list = vi.spyOn(bridge.changes, 'list').mockResolvedValue(success(SECOND));

        renderHook(() => useChangeList('team'));

        await act(async () => {
            await vi.waitFor(() => {
                expect(list).toHaveBeenCalledTimes(1);
            });
        });
        await act(async () => {
            changesPageStore.getState().moved();
            await vi.waitFor(() => {
                expect(list).toHaveBeenCalledTimes(2);
            });
        });

        expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ limit: 100 }));
    });
});
