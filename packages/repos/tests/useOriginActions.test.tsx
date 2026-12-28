import { MessagesProvider } from '@mandor/i18n';
import { success } from '@mandor/ipc';
import type { FakeBridge } from '@mandor/ipc/testing';
import { createOrigin } from '@mandor/schema';
import { ToastProvider, TooltipProvider } from '@mandor/ui';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { bridge, shellStore } from '@mandor/shell';
import { useOriginActions } from '../src/hooks/useOriginActions.js';

const fakeBridge = bridge as FakeBridge;
const TEAM = createOrigin({ id: 'team', name: 'Team', url: 'https://github.com/team/api.git' });

function Wrapper({ children }: { children: ReactNode }) {
    return (
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <ToastProvider messages={{ close: 'Close', label: 'Notice', region: 'Notices' }}>
                    {children}
                </ToastProvider>
            </TooltipProvider>
        </MessagesProvider>
    );
}

function hookOf(
    activeOriginId: string | null,
    onSwitch: (id: string) => Promise<void>,
    refresh: () => void,
) {
    return renderHook(() => useOriginActions({ activeOriginId, onSwitch, refresh }), {
        wrapper: Wrapper,
    });
}

describe('useOriginActions', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('renames through the channel with the trimmed name, and reads the list again', async () => {
        const refresh = vi.fn();
        const rename = vi.spyOn(fakeBridge.origin, 'rename').mockResolvedValue(success(TEAM));
        const hook = hookOf('local', vi.fn(), refresh);

        let accepted = false;

        act(() => {
            accepted = hook.result.current.actions.rename(TEAM, ' Equipo ');
        });

        expect(accepted).toBe(true);

        await waitFor(() => {
            expect(refresh).toHaveBeenCalled();
        });
        expect(rename).toHaveBeenCalledWith({ id: TEAM.id, name: 'Equipo' });
    });

    it('refuses an empty name without asking anything', () => {
        const rename = vi.spyOn(fakeBridge.origin, 'rename');
        const hook = hookOf('local', vi.fn(), vi.fn());

        let accepted = true;

        act(() => {
            accepted = hook.result.current.actions.rename(TEAM, '   ');
        });

        expect(accepted).toBe(false);
        expect(rename).not.toHaveBeenCalled();
    });

    it('empties an origin through the channel, and reads the list again', async () => {
        const refresh = vi.fn();
        const empty = vi.spyOn(fakeBridge.origin, 'empty').mockResolvedValue(success({}));
        const hook = hookOf('local', vi.fn(), refresh);

        act(() => {
            hook.result.current.actions.confirmEmpty(TEAM);
        });

        await waitFor(() => {
            expect(refresh).toHaveBeenCalled();
        });
        expect(empty).toHaveBeenCalledWith({ id: TEAM.id });
    });

    /** Its saved session still names the workspaces just emptied: main tells the window instead. */
    it('does not restore the saved session over the origin it just emptied', async () => {
        const refresh = vi.fn();
        const load = vi.spyOn(fakeBridge.session, 'load');
        const hook = hookOf(TEAM.id, vi.fn(), refresh);

        vi.spyOn(fakeBridge.origin, 'empty').mockResolvedValue(success({}));
        act(() => {
            hook.result.current.actions.confirmEmpty(TEAM);
        });

        await waitFor(() => {
            expect(refresh).toHaveBeenCalled();
        });
        expect(load).not.toHaveBeenCalled();
    });

    /** Main lets go of the origin it removes: the window has to stand elsewhere before. */
    it('leaves the origin in use for Local before asking to remove it', async () => {
        const asked: string[] = [];
        const hook = hookOf(
            TEAM.id,
            (id) => {
                asked.push(`switch ${id}`);
                shellStore.setState({ activeOriginId: id });

                return Promise.resolve();
            },
            vi.fn(),
        );

        vi.spyOn(fakeBridge.origin, 'remove').mockImplementation(({ id }) => {
            asked.push(`remove ${id}`);

            return Promise.resolve(success({}));
        });
        shellStore.setState({ activeOriginId: TEAM.id });
        act(() => {
            hook.result.current.actions.confirmRemove(TEAM);
        });

        await waitFor(() => {
            expect(asked).toEqual(['switch local', 'remove team']);
        });
    });

    it('removes nothing while the window has not left the origin in use', async () => {
        const remove = vi.spyOn(fakeBridge.origin, 'remove').mockResolvedValue(success({}));
        const onSwitch = vi.fn(() => Promise.resolve());
        const hook = hookOf(TEAM.id, onSwitch, vi.fn());

        shellStore.setState({ activeOriginId: TEAM.id });
        await act(async () => {
            hook.result.current.actions.confirmRemove(TEAM);
            await Promise.resolve();
        });

        expect(onSwitch).toHaveBeenCalledWith('local');
        expect(remove).not.toHaveBeenCalled();
    });
});
