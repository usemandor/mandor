import { MessagesProvider } from '@mandor/i18n';
import { failure, success, type OpenedOrigin, type Result } from '@mandor/ipc';
import type { FakeBridge } from '@mandor/ipc/testing';
import { createLocalOrigin, createOrigin, createRepo, type Origin } from '@mandor/schema';
import { bridge, shellStore } from '@mandor/shell';
import { ToastProvider, TooltipProvider } from '@mandor/ui';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OriginFailureToast } from '../src/components/notice/OriginFailureToast.js';
import { useOriginBoot } from '../src/hooks/useOriginBoot.js';

const LOCAL = createLocalOrigin('Local');
const TEAM = createOrigin({ id: 'team', name: 'Team', url: 'https://github.com/team/api.git' });
const OPENED: OpenedOrigin = { repo: createRepo({ name: 'Demo' }), workspaces: [] };

const UNREADABLE = 'Mandor could not read the requested file.';

/** As both apps mount it: the boot above the toasts of the window, which are inside the app. */
function Window({ adopt }: { adopt: Parameters<typeof useOriginBoot>[0] }) {
    useOriginBoot(adopt);

    return (
        <TooltipProvider>
            <ToastProvider messages={{ close: 'Close', label: 'Notice', region: 'Notices' }}>
                <OriginFailureToast />
            </ToastProvider>
        </TooltipProvider>
    );
}

function boot(adopt: Parameters<typeof useOriginBoot>[0]) {
    return render(
        <MessagesProvider preferences={{ language: 'en' }}>
            <Window adopt={adopt} />
        </MessagesProvider>,
    );
}

beforeEach(() => {
    vi.restoreAllMocks();
    shellStore.getState().reset();
});

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

describe('opening the origin the window starts in', () => {
    it('lists the origins, opens the first one and hands what it holds to the app', async () => {
        const adopt = vi.fn(() => Promise.resolve());
        const open = vi.spyOn(bridge.origin, 'switch').mockResolvedValue(success(OPENED));

        vi.spyOn(bridge.origin, 'list').mockResolvedValue(success([LOCAL, TEAM]));
        boot(adopt);

        await waitFor(() => {
            expect(adopt).toHaveBeenCalledWith(LOCAL.id, OPENED);
        });

        expect(open).toHaveBeenCalledWith({ id: LOCAL.id });
        expect(shellStore.getState().origins).toEqual([LOCAL, TEAM]);
    });

    it('opens the one the app was left in, without going through the first', async () => {
        const adopt = vi.fn(() => Promise.resolve());
        const open = vi.spyOn(bridge.origin, 'switch').mockResolvedValue(success(OPENED));

        vi.spyOn(bridge.origin, 'list').mockResolvedValue(success([LOCAL, TEAM]));
        vi.spyOn(bridge.origin, 'active').mockResolvedValue(success({ id: TEAM.id }));
        boot(adopt);

        await waitFor(() => {
            expect(adopt).toHaveBeenCalledWith(TEAM.id, OPENED);
        });

        expect(open.mock.calls).toEqual([[{ id: TEAM.id }]]);
        expect(adopt).toHaveBeenCalledTimes(1);
    });

    it('falls back to the first one when that one does not open, and says why', async () => {
        const adopt = vi.fn(() => Promise.resolve());
        const open = vi
            .spyOn(bridge.origin, 'switch')
            .mockResolvedValueOnce(failure('fs-read', 'unreadable'))
            .mockResolvedValue(success(OPENED));

        vi.spyOn(bridge.origin, 'list').mockResolvedValue(success([LOCAL, TEAM]));
        vi.spyOn(bridge.origin, 'active').mockResolvedValue(success({ id: TEAM.id }));
        boot(adopt);

        expect(await screen.findByText(UNREADABLE)).toBeVisible();
        await waitFor(() => {
            expect(adopt).toHaveBeenCalledWith(LOCAL.id, OPENED);
        });

        expect(open.mock.calls).toEqual([[{ id: TEAM.id }], [{ id: LOCAL.id }]]);
    });

    it('lists the origins and opens nothing when one is already open', async () => {
        const adopt = vi.fn(() => Promise.resolve());
        const open = vi.spyOn(bridge.origin, 'switch').mockResolvedValue(success(OPENED));

        shellStore.setState({ activeOriginId: 'team' });
        vi.spyOn(bridge.origin, 'list').mockResolvedValue(success([LOCAL, TEAM]));
        boot(adopt);

        await waitFor(() => {
            expect(shellStore.getState().origins).toEqual([LOCAL, TEAM]);
        });

        expect(open).not.toHaveBeenCalled();
        expect(adopt).not.toHaveBeenCalled();
    });

    it('lists the origins again when another process adds one', async () => {
        const list = vi.spyOn(bridge.origin, 'list').mockResolvedValue(success([LOCAL]));

        shellStore.setState({ activeOriginId: LOCAL.id });
        boot(vi.fn(() => Promise.resolve()));
        await waitFor(() => {
            expect(shellStore.getState().origins).toEqual([LOCAL]);
        });

        list.mockResolvedValue(success([LOCAL, TEAM]));
        (bridge as FakeBridge).emitRepoChanged({ changes: [{ area: 'origins' }] });

        await waitFor(() => {
            expect(shellStore.getState().origins).toEqual([LOCAL, TEAM]);
        });
    });

    /** Nothing here blocks the window: it stays as the app settles it, and says why. */
    it('leaves the window as it was when main cannot list the origins, and says why', async () => {
        const adopt = vi.fn(() => Promise.resolve());
        const list = vi
            .spyOn(bridge.origin, 'list')
            .mockResolvedValue(failure('fs-read', 'unreadable'));

        boot(adopt);

        expect(await screen.findByText(UNREADABLE)).toBeVisible();
        expect(list).toHaveBeenCalled();
        expect(adopt).not.toHaveBeenCalled();
        expect(shellStore.getState().origins).toEqual([]);
    });

    it('adopts nothing when main refuses to open the origin, and says why', async () => {
        const adopt = vi.fn(() => Promise.resolve());
        const open = vi
            .spyOn(bridge.origin, 'switch')
            .mockResolvedValue(failure('fs-read', 'unreadable'));

        vi.spyOn(bridge.origin, 'list').mockResolvedValue(success([LOCAL]));
        boot(adopt);

        expect(await screen.findByText(UNREADABLE)).toBeVisible();
        expect(open).toHaveBeenCalled();
        expect(adopt).not.toHaveBeenCalled();
    });

    /** A window that closed while the list was on its way has nobody to hand the origin to. */
    it('does nothing with an answer that arrives after the window is gone', async () => {
        const adopt = vi.fn(() => Promise.resolve());
        let answer: (result: Result<Origin[]>) => void = () => undefined;

        vi.spyOn(bridge.origin, 'list').mockReturnValue(
            new Promise((resolve) => {
                answer = resolve;
            }),
        );

        const { unmount } = boot(adopt);

        unmount();
        answer(success([LOCAL]));

        // Every step after the list is a microtask: letting a handful go by lets all of them run.
        for (let turn = 0; turn < 5; turn += 1) {
            await Promise.resolve();
        }

        expect(adopt).not.toHaveBeenCalled();
        expect(shellStore.getState().origins).toEqual([]);
    });
});
