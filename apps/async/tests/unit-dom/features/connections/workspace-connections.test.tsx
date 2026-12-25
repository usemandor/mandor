import { success } from '@mandor/ipc';
import { shellStore } from '@mandor/shell';
import { cleanup, act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../../src/renderer/app/async-bridge.js';
import {
    ConnectionsSidebar,
    connectionsStore,
    WorkspaceConnections,
} from '../../../../src/renderer/features/connections/index.js';

import { AppProviders } from '../../support/app-providers.js';
import { fakeConnection } from './support/fake-connections.js';

beforeEach(() => {
    vi.restoreAllMocks();
    connectionsStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local APIs', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
    vi.spyOn(asyncBridge.connection, 'list').mockResolvedValue(
        success([fakeConnection('echo', 'Echo')]),
    );
});

afterEach(() => {
    // The window goes first: resetting a store under a mounted tree is an update outside act.
    cleanup();

    shellStore.getState().reset();
});

describe('the connections the window keeps', () => {
    /**
     * Folding a section unmounts its body. A body that loaded on mount wiped the live states,
     * blanked the panel of every open connection and dialled the restored ones a second time.
     */
    it('keeps the connections and their live state through a fold of the section', async () => {
        render(<WorkspaceConnections />, { wrapper: AppProviders });

        const unfolded = render(<ConnectionsSidebar />, { wrapper: AppProviders });

        await screen.findByRole('option', { name: 'Echo' });
        act(() => {
            connectionsStore.getState().setConnectionState('echo', 'open');
        });
        unfolded.unmount();
        render(<ConnectionsSidebar />, { wrapper: AppProviders });

        expect(screen.getByRole('option', { name: 'Echo' })).toBeVisible();
        expect(connectionsStore.getState().states['echo']).toBe('open');
        expect(asyncBridge.connection.list).toHaveBeenCalledTimes(1);
    });

    /** Changing workspace neither closes a socket nor forgets what the window knows of it. */
    it('keeps a live connection through a change of workspace and back', async () => {
        const close = vi.spyOn(asyncBridge.ws, 'close');
        const open = vi.spyOn(asyncBridge.ws, 'open');

        render(<WorkspaceConnections />, { wrapper: AppProviders });
        await vi.waitFor(() => {
            expect(connectionsStore.getState().connections).toHaveLength(1);
        });
        act(() => {
            connectionsStore.getState().setConnectionState('echo', 'open');
        });
        act(() => {
            shellStore.getState().setActiveWorkspace('orders');
        });
        await vi.waitFor(() => {
            expect(connectionsStore.getState().connections).toHaveLength(1);
        });

        expect(connectionsStore.getState().states['echo']).toBe('open');

        act(() => {
            shellStore.getState().setActiveWorkspace('events');
        });
        await vi.waitFor(() => {
            expect(connectionsStore.getState().connections).toHaveLength(1);
        });

        expect(connectionsStore.getState().states['echo']).toBe('open');
        expect(connectionsStore.getState().openedAt['echo']).toBeDefined();
        expect(close).not.toHaveBeenCalled();
        expect(open).not.toHaveBeenCalled();
    });
});
