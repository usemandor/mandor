import { success } from '@mandor/ipc';
import { bridge } from '@mandor/shell';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useTakeBack } from '../src/hooks/useTakeBack.js';
import { changesPageStore } from '../src/lib/changes-page-store.js';
import { forgetChanges, Wrapper } from './support/change-fixtures.js';

const CHANGE = 'a1b2c3d4e5f6a7b8c9d0a1b2c3d4e5f6a7b8c9d0';

beforeEach(() => {
    vi.restoreAllMocks();
});

afterEach(() => {
    cleanup();
    forgetChanges();
});

describe('taking a change back (useTakeBack)', () => {
    it('shows it taken before main answers', () => {
        vi.spyOn(bridge.changes, 'undo').mockReturnValue(new Promise(() => undefined));
        const hook = renderHook(() => useTakeBack('team'), { wrapper: Wrapper });

        act(() => {
            hook.result.current(CHANGE, 0);
        });

        expect(changesPageStore.getState().taken).toEqual([`${CHANGE}:0`]);
    });

    it('takes the mark off when there was nothing to bring back', async () => {
        vi.spyOn(bridge.changes, 'undo').mockResolvedValue(success({ status: 'nothing' }));
        const hook = renderHook(() => useTakeBack('team'), { wrapper: Wrapper });

        act(() => {
            hook.result.current(CHANGE);
        });
        await act(() => Promise.resolve());

        expect(changesPageStore.getState().taken).toEqual([]);
    });
});
