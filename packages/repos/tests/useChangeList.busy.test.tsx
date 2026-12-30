import { success, type ChangeList, type Result } from '@mandor/ipc';
import { bridge } from '@mandor/shell';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useChangeList } from '../src/hooks/useChangeList.js';
import { changesPageStore } from '../src/lib/changes-page-store.js';
import { changeOf, forgetChanges } from './support/change-fixtures.js';

beforeEach(() => {
    vi.restoreAllMocks();
    vi.useFakeTimers();
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    forgetChanges();
});

/** A bridge whose every reading of the history takes `ms`, and gives one change named by its turn. */
function slow(ms: number) {
    let turn = 0;

    return vi.spyOn(bridge.changes, 'list').mockImplementation(() => {
        turn += 1;
        const page: ChangeList = {
            changes: [changeOf({ id: `read ${String(turn)}` })],
            next: null,
            pending: null,
        };

        return new Promise<Result<ChangeList>>((resolve) => {
            // timing-policy: how long a reading takes is the subject; the clock is a false one.
            setTimeout(() => {
                resolve(success(page));
            }, ms);
        });
    });
}

async function pass(ms: number): Promise<void> {
    await act(() => vi.advanceTimersByTimeAsync(ms));
}

describe('a history that moves faster than it is read (useChangeList, followHistory)', () => {
    /** An agent saving without pause restarted the reading each time, and the list never came. */
    it('shows every reading that ends, and reads again a while after it', async () => {
        const list = slow(500);
        const hook = renderHook(() => useChangeList('team'));

        for (let at = 0; at < 50; at += 1) {
            await pass(100);
            act(() => {
                changesPageStore.getState().moved();
            });
        }

        expect(hook.result.current.rows[0]?.id).toMatch(/^read [2-4]$/u);
        expect(list.mock.calls.length).toBeLessThanOrEqual(4);

        // The last thing saved is read too, with nothing more to call for it.
        const seen = list.mock.calls.length;

        await pass(3000);
        expect(list).toHaveBeenCalledTimes(seen + 1);
        expect(hook.result.current.rows[0]?.id).toBe(`read ${String(seen + 1)}`);
    });

    it('says it is reading when another filter takes long, instead of the rows of the last', async () => {
        slow(1000);
        const hook = renderHook(() => useChangeList('team'));

        await pass(1000);
        expect(hook.result.current.status).toBe('ready');

        act(() => {
            changesPageStore.getState().setShow('deleted');
        });
        await pass(100);
        expect(hook.result.current.rows).toHaveLength(1);
        await pass(300);
        expect(hook.result.current.status).toBe('reading');
        await pass(1000);
        expect(hook.result.current.status).toBe('ready');
    });
});
