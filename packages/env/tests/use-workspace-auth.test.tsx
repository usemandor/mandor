import { success, failure } from '@mandor/ipc';
import type { FakeBridge } from '@mandor/ipc/testing';
import type { AuthConfig } from '@mandor/schema';
import { bridge } from '@mandor/shell';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useWorkspaceAuth } from '../src/hooks/useWorkspaceAuth.js';

const AFTER_DEBOUNCE = 400;

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    // The window goes first: resetting state under a mounted tree is an update outside act.
    cleanup();

    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('useWorkspaceAuth', () => {
    it('reads the auth of the workspace through the bridge', async () => {
        vi.spyOn(bridge.auth, 'read').mockResolvedValue(success({ auth: { type: 'none' } }));

        const { result } = renderHook(() => useWorkspaceAuth('payments'));

        await act(() => vi.advanceTimersByTimeAsync(0));

        expect(bridge.auth.read).toHaveBeenCalledWith({
            workspaceId: 'payments',
        });
        expect(result.current.auth).toEqual({ type: 'none' });
    });

    /** An agent writes the file of the workspace while the window has its auth on screen. */
    it('reads it again when the workspace changes on disk, and only then', async () => {
        const read = vi
            .spyOn(bridge.auth, 'read')
            .mockResolvedValueOnce(success({ auth: { type: 'none' } }))
            .mockResolvedValue(success({ auth: { type: 'bearer', token: 'agent' } }));
        const { result } = renderHook(() => useWorkspaceAuth('payments'));
        const changed = (workspaceId: string): Promise<void> =>
            act(async () => {
                (bridge as FakeBridge).emitRepoChanged({
                    changes: [{ area: 'workspace', workspaceId }],
                });
                await vi.advanceTimersByTimeAsync(0);
            });

        await act(() => vi.advanceTimersByTimeAsync(0));
        await changed('billing');

        expect(read).toHaveBeenCalledTimes(1);

        await changed('payments');

        expect(result.current.auth).toEqual({ type: 'bearer', token: 'agent' });
    });

    it('writes once the typing stops, and only the last value', async () => {
        const write = vi.spyOn(bridge.auth, 'write').mockResolvedValue(success({}));
        const { result } = renderHook(() => useWorkspaceAuth('payments'));

        await act(() => vi.advanceTimersByTimeAsync(0));

        act(() => {
            result.current.setAuth({ type: 'basic', username: 'u', password: 'p' }, vi.fn());
        });
        act(() => {
            result.current.setAuth({ type: 'none' }, vi.fn());
        });

        await act(() => vi.advanceTimersByTimeAsync(AFTER_DEBOUNCE));

        expect(write).toHaveBeenCalledTimes(1);
        expect(write).toHaveBeenCalledWith({
            workspaceId: 'payments',
            auth: { type: 'none' },
        });
    });

    /** Closing the dialog right after the last keystroke must not be what loses the write. */
    it('writes the last value even when the dialog closes inside the pause', async () => {
        const write = vi.spyOn(bridge.auth, 'write').mockResolvedValue(success({}));
        const { result, unmount } = renderHook(() => useWorkspaceAuth('payments'));

        await act(() => vi.advanceTimersByTimeAsync(0));

        act(() => {
            result.current.setAuth({ type: 'none' }, vi.fn());
        });
        unmount();
        await vi.advanceTimersByTimeAsync(AFTER_DEBOUNCE);

        expect(write).toHaveBeenCalledWith({
            workspaceId: 'payments',
            auth: { type: 'none' },
        });
    });

    it('shows nothing of the last workspace while the next one is read', async () => {
        // The second read never lands: what shows meanwhile is what the test looks at.
        vi.spyOn(bridge.auth, 'read')
            .mockResolvedValueOnce(success({ auth: { type: 'none' } }))
            .mockReturnValueOnce(new Promise(() => undefined));

        const { rerender, result } = renderHook(({ id }) => useWorkspaceAuth(id), {
            initialProps: { id: 'payments' },
        });

        await act(() => vi.advanceTimersByTimeAsync(0));

        expect(result.current.auth).toEqual({ type: 'none' });

        rerender({ id: 'billing' });

        expect(result.current.auth).toBeNull();
    });

    it('puts the value on disk back when the write is refused', async () => {
        vi.spyOn(bridge.auth, 'read').mockResolvedValue(success({ auth: { type: 'none' } }));
        vi.spyOn(bridge.auth, 'write').mockResolvedValue(failure('fs-write', 'no'));

        const onError = vi.fn();
        const { result } = renderHook(() => useWorkspaceAuth('payments'));

        await act(() => vi.advanceTimersByTimeAsync(0));

        act(() => {
            result.current.setAuth({ type: 'basic', username: 'u', password: 'p' }, onError);
        });

        await act(() => vi.advanceTimersByTimeAsync(AFTER_DEBOUNCE));

        expect(result.current.auth).toEqual({ type: 'none' });
        expect(onError).toHaveBeenCalledWith('fs-write');
    });

    it('keeps what was typed while the first read travelled', async () => {
        let answer: () => void = () => undefined;

        vi.spyOn(bridge.auth, 'read').mockReturnValue(
            new Promise((resolve) => {
                answer = () => {
                    resolve(success({ auth: { type: 'bearer', token: 'disk' } }));
                };
            }),
        );
        vi.spyOn(bridge.auth, 'write').mockResolvedValue(success({}));

        const { result } = renderHook(() => useWorkspaceAuth('payments'));

        await act(() => vi.advanceTimersByTimeAsync(0));
        act(() => {
            result.current.setAuth({ type: 'bearer', token: 'typed' }, vi.fn());
        });
        await act(async () => {
            answer();
            await vi.advanceTimersByTimeAsync(AFTER_DEBOUNCE);
        });

        expect(result.current.auth).toEqual({ type: 'bearer', token: 'typed' });
    });

    it('goes back to what the disk holds when a write made before the first read is refused', async () => {
        let answer: () => void = () => undefined;

        vi.spyOn(bridge.auth, 'read').mockReturnValue(
            new Promise((resolve) => {
                answer = () => {
                    resolve(success({ auth: { type: 'bearer', token: 'disk' } }));
                };
            }),
        );
        vi.spyOn(bridge.auth, 'write').mockResolvedValue(failure('fs-write', 'no'));

        const { result } = renderHook(() => useWorkspaceAuth('payments'));

        await act(() => vi.advanceTimersByTimeAsync(0));
        act(() => {
            result.current.setAuth({ type: 'bearer', token: 'typed' }, vi.fn());
        });
        await act(async () => {
            answer();
            await vi.advanceTimersByTimeAsync(AFTER_DEBOUNCE);
        });

        expect(result.current.auth).toEqual({ type: 'bearer', token: 'disk' });
    });

    it('keeps the auth of the workspace on screen when a write of the one before is refused', async () => {
        vi.spyOn(bridge.auth, 'read').mockImplementation(({ workspaceId }) =>
            Promise.resolve(success({ auth: { type: 'bearer', token: workspaceId } })),
        );
        vi.spyOn(bridge.auth, 'write').mockResolvedValue(failure('fs-write', 'no'));

        const { rerender, result } = renderHook(({ id }) => useWorkspaceAuth(id), {
            initialProps: { id: 'payments' },
        });

        await act(() => vi.advanceTimersByTimeAsync(0));
        act(() => {
            result.current.setAuth({ type: 'bearer', token: 'typed' }, vi.fn());
        });
        rerender({ id: 'orders' });
        await act(() => vi.advanceTimersByTimeAsync(AFTER_DEBOUNCE));

        expect(result.current.auth).toEqual({ type: 'bearer', token: 'orders' });
    });

    it('writes what still waits before it reads the workspace again', async () => {
        let onDisk: AuthConfig | null = { type: 'bearer', token: 'disk' };

        vi.spyOn(bridge.auth, 'read').mockImplementation(() =>
            Promise.resolve(success({ auth: onDisk })),
        );
        vi.spyOn(bridge.auth, 'write').mockImplementation(({ auth }) => {
            onDisk = auth;

            return Promise.resolve(success({}));
        });

        const first = renderHook(() => useWorkspaceAuth('payments'));

        await act(() => vi.advanceTimersByTimeAsync(0));
        act(() => {
            first.result.current.setAuth({ type: 'bearer', token: 'typed' }, vi.fn());
        });
        first.unmount();

        const again = renderHook(() => useWorkspaceAuth('payments'));

        await act(() => vi.advanceTimersByTimeAsync(AFTER_DEBOUNCE));

        expect(again.result.current.auth).toEqual({ type: 'bearer', token: 'typed' });
    });
});
