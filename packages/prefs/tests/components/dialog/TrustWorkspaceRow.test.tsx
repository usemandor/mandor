import { MessagesProvider } from '@mandor/i18n';
import { failure, success } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { ToastProvider, TooltipProvider } from '@mandor/ui';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TrustWorkspaceRow } from '../../../src/components/dialog/TrustWorkspaceRow.js';

const NAME = 'Trust this workspace';

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
    vi.restoreAllMocks();
});

function drawIn(workspaceId: string | null) {
    shellStore.setState({ activeWorkspaceId: workspaceId });
    render(
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <ToastProvider messages={{ close: 'Close', label: 'Notice', region: 'Notices' }}>
                    <TrustWorkspaceRow />
                </ToastProvider>
            </TooltipProvider>
        </MessagesProvider>,
    );
}

describe('the trust of the workspace in front', () => {
    it('shows what main holds of that workspace, and takes it back', async () => {
        const read = vi
            .spyOn(bridge.scripts, 'readTrust')
            .mockImplementation((id) => Promise.resolve(success({ trusted: id === 'events' })));
        const write = vi.spyOn(bridge.scripts, 'writeTrust').mockResolvedValue(success({}));

        drawIn('events');

        const pill = await screen.findByRole('switch', { name: NAME });

        expect(read).toHaveBeenCalledWith('events');
        expect(pill).toBeChecked();
        fireEvent.click(pill);
        expect(write).toHaveBeenCalledWith({ trusted: false, workspaceId: 'events' });
        expect(pill).not.toBeChecked();

        act(() => {
            shellStore.setState({ activeWorkspaceId: 'other' });
        });

        expect(await screen.findByRole('switch', { name: NAME })).not.toBeChecked();
        expect(read).toHaveBeenLastCalledWith('other');
    });

    it('goes back, and says why, when main refuses', async () => {
        vi.spyOn(bridge.scripts, 'writeTrust').mockResolvedValue(failure('fs-write', 'disk full'));
        drawIn('events');

        const pill = await screen.findByRole('switch', { name: NAME });

        fireEvent.click(pill);

        await waitFor(() => {
            expect(pill).not.toBeChecked();
        });
        expect(await screen.findByText('Mandor could not save the requested file.')).toBeVisible();
    });

    it('draws nothing with no workspace open', () => {
        const read = vi.spyOn(bridge.scripts, 'readTrust');

        drawIn(null);

        expect(screen.queryByRole('switch')).toBeNull();
        expect(read).not.toHaveBeenCalled();
    });
});
