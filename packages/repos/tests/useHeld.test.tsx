import { success, type Result } from '@mandor/ipc';
import { shellStore } from '@mandor/shell';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { useHeld } from '../src/hooks/useHeld.js';
import { useViewedOrigin } from '../src/hooks/useViewedOrigin.js';

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

describe('one answer held while it is on screen (useHeld)', () => {
    it('lets the last one go with the next key, and keeps a late one out', async () => {
        const gates = new Map<string, (answer: Result<string>) => void>();
        const hook = renderHook(
            ({ key }) =>
                useHeld(
                    key,
                    () =>
                        new Promise<Result<string>>((resolve) => {
                            gates.set(key, resolve);
                        }),
                ),
            { initialProps: { key: 'one' } },
        );

        expect(hook.result.current).toBeUndefined();
        hook.rerender({ key: 'two' });
        act(() => {
            gates.get('two')?.(success('second'));
        });
        await act(() => Promise.resolve());
        act(() => {
            gates.get('one')?.(success('first'));
        });
        await act(() => Promise.resolve());

        expect(hook.result.current).toBe('second');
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
