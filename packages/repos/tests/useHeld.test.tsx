import { success, type ChangeDetail, type Result } from '@mandor/ipc';
import { shellStore } from '@mandor/shell';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useHeld } from '../src/hooks/useHeld.js';
import { useViewedOrigin } from '../src/hooks/useViewedOrigin.js';
import { changesPageStore } from '../src/lib/changes-page-store.js';
import { detailOfChange, forgetChanges } from './support/change-fixtures.js';

type Asked = { of: string; key: string };

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    forgetChanges();
    shellStore.getState().reset();
});

/** The hook over answers given by hand, by their key. */
function held(initialProps: Asked) {
    const gates = new Map<string, (answer: Result<ChangeDetail>) => void>();
    const hook = renderHook(
        ({ of, key }: Asked) =>
            useHeld('change', {
                of,
                key,
                ask: () =>
                    new Promise<Result<ChangeDetail>>((resolve) => {
                        gates.set(key, resolve);
                    }),
            }),
        { initialProps },
    );

    async function answer(key: string): Promise<void> {
        await act(async () => {
            gates.get(key)?.(success(detailOfChange({ id: key })));
            await Promise.resolve();
        });
    }

    return { hook, answer };
}

describe('one answer held for its place in the page (useHeld)', () => {
    it('keeps the last one until the next is in, and a late one out', async () => {
        const { hook, answer } = held({ of: 'team', key: 'one' });

        expect(hook.result.current).toBeUndefined();
        await answer('one');
        hook.rerender({ of: 'team', key: 'two' });
        expect(hook.result.current?.id).toBe('one');

        hook.rerender({ of: 'team', key: 'three' });
        await answer('three');
        await answer('two');
        expect(hook.result.current?.id).toBe('three');
    });

    it('lets go of the last one when the next takes long (letGoIfSlow)', async () => {
        vi.useFakeTimers();
        const { hook, answer } = held({ of: 'team', key: 'one' });

        await answer('one');
        hook.rerender({ of: 'team', key: 'two' });
        act(() => {
            vi.advanceTimersByTime(400);
        });
        expect(hook.result.current).toBeUndefined();

        await answer('two');
        expect(hook.result.current?.id).toBe('two');
    });

    it('is there at once for the page that comes back, and never for another origin', async () => {
        const first = held({ of: 'team', key: 'one' });

        await first.answer('one');
        first.hook.unmount();

        expect(held({ of: 'team', key: 'one' }).hook.result.current?.id).toBe('one');
        expect(held({ of: 'local', key: 'one' }).hook.result.current).toBeUndefined();
    });

    it('holds nothing of an answer that comes in once the page is closed', async () => {
        const { hook, answer } = held({ of: 'team', key: 'one' });

        hook.unmount();
        await answer('one');

        expect(changesPageStore.getState().change).toBeNull();
    });
});

describe('the origin whose history is on screen (useViewedOrigin)', () => {
    it('is the one asked for, or else the one the window works in', () => {
        shellStore.setState({ activeOriginId: 'team' });
        const hook = renderHook(() => useViewedOrigin());

        expect(hook.result.current.id).toBe('team');
        act(() => {
            shellStore.getState().showChangesOf('local');
        });
        expect(hook.result.current.id).toBe('local');
    });
});
