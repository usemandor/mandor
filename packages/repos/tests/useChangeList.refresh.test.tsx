import { success, type ChangeList } from '@mandor/ipc';
import { bridge } from '@mandor/shell';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useChangeList } from '../src/hooks/useChangeList.js';
import { changesPageStore } from '../src/lib/changes-page-store.js';
import { changeOf, forgetChanges } from './support/change-fixtures.js';

const HEAD = 'a1b2c3d4e5f6a7b8c9d0a1b2c3d4e5f6a7b8c9d0';

/** A history of `length` changes, newest first. */
function idsOf(length: number): string[] {
    return Array.from({ length }, (_, at) => `c${String(length - at)}`);
}

function pageOf(ids: readonly string[], limit: number, skip: number): ChangeList {
    const changes = ids.slice(skip, skip + limit).map((id) => changeOf({ id }));
    const end = skip + changes.length;

    return { changes, next: end < ids.length ? { head: HEAD, skip: end } : null, pending: null };
}

/** The bridge over `ids`, answering at once until told to keep its answers back. */
function serve(ids: string[]) {
    const held: (() => void)[] = [];
    const gate = { holding: false };
    const list = vi.spyOn(bridge.changes, 'list').mockImplementation(({ limit, from }) => {
        const answer = success(pageOf(ids, limit, from?.skip ?? 0));

        if (!gate.holding) {
            return Promise.resolve(answer);
        }

        return new Promise((resolve) => {
            held.push(() => {
                resolve(answer);
            });
        });
    });

    return { list, held, gate };
}

/** The hook, with how many rows it gave at each draw. */
function opened() {
    const drawn: number[] = [];
    const hook = renderHook(() => {
        const listing = useChangeList('team');

        drawn.push(listing.rows.length);

        return listing;
    });

    return { hook, drawn };
}

beforeEach(() => {
    vi.restoreAllMocks();
});

afterEach(() => {
    cleanup();
    forgetChanges();
});

describe('the history read again under the person (useChangeList)', () => {
    it('gives back as far as it had read, and keeps the rows meanwhile', async () => {
        const ids = idsOf(1000);
        const { list } = serve(ids);
        const { hook, drawn } = opened();

        for (const rows of [100, 200, 300, 400, 500]) {
            await waitFor(() => {
                expect(hook.result.current.rows).toHaveLength(rows);
            });

            if (rows < 500) {
                act(() => {
                    hook.result.current.more();
                });
            }
        }

        const reading = hook.result.current.rows[449]?.id;
        const from = drawn.length;

        ids.unshift('new');
        act(() => {
            changesPageStore.getState().moved();
        });
        await waitFor(() => {
            expect(hook.result.current.rows[0]?.id).toBe('new');
        });

        expect(hook.result.current.rows).toHaveLength(500);
        expect(hook.result.current.rows[450]?.id).toBe(reading);
        expect(Math.min(...drawn.slice(from))).toBe(500);

        act(() => {
            changesPageStore.getState().setQuery('users');
        });
        await waitFor(() => {
            expect(hook.result.current.rows).toHaveLength(100);
        });
        expect(list).toHaveBeenLastCalledWith(
            expect.objectContaining({ query: 'users', limit: 100 }),
        );
    });

    it('keeps the new change when a next page was asked for while it was read', async () => {
        const ids = idsOf(1000);
        const { held, gate } = serve(ids);
        const { hook } = opened();

        await waitFor(() => {
            expect(hook.result.current.rows).toHaveLength(100);
        });
        gate.holding = true;
        ids.unshift('new');
        act(() => {
            changesPageStore.getState().moved();
        });
        await waitFor(() => {
            expect(held).toHaveLength(1);
        });
        act(() => {
            hook.result.current.more();
        });

        // The reading answers first, then whatever was asked for meanwhile.
        while (held.length > 0) {
            await act(async () => {
                held.shift()?.();
                await Promise.resolve();
            });
        }

        expect(hook.result.current.rows[0]?.id).toBe('new');
    });
});
