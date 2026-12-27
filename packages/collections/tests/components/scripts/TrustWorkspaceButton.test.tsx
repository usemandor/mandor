import { failure, success } from '@mandor/ipc';
import { bridge } from '@mandor/shell';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TrustWorkspaceButton } from '../../../src/components/scripts/TrustWorkspaceButton.js';
import { AppProviders } from '../../support/app-providers.js';

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

function pressed() {
    const onTrusted = vi.fn();

    render(
        <AppProviders>
            <TrustWorkspaceButton onTrusted={onTrusted} workspaceId="events" />
        </AppProviders>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Trust this workspace' }));

    return onTrusted;
}

describe('trusting every script of a workspace at once', () => {
    it('tells main which workspace, and whoever asked once main wrote it', async () => {
        const write = vi.spyOn(bridge.scripts, 'writeTrust').mockResolvedValue(success({}));
        const onTrusted = pressed();

        expect(write).toHaveBeenCalledWith({ trusted: true, workspaceId: 'events' });
        await waitFor(() => {
            expect(onTrusted).toHaveBeenCalledOnce();
        });
    });

    it('says why when main could not', async () => {
        vi.spyOn(bridge.scripts, 'writeTrust').mockResolvedValue(failure('fs-write', 'disk full'));

        const onTrusted = pressed();

        expect(await screen.findByText('Mandor could not save the requested file.')).toBeVisible();
        expect(onTrusted).not.toHaveBeenCalled();
    });
});
