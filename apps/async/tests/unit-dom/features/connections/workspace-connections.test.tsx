import { envStore } from '@mandor/env';
import { success } from '@mandor/ipc';
import type { FakeBridge } from '@mandor/ipc/testing';
import type { Connection } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { cleanup, act, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { activityStore } from '../../../../src/renderer/activity/activity-store.js';
import { asyncBridge } from '../../../../src/renderer/app/async-bridge.js';
import {
    ConnectionsSidebar,
    connectionsStore,
    WorkspaceConnections,
} from '../../../../src/renderer/features/connections/index.js';
import { useConnectionPushes } from '../../../../src/renderer/features/connections/hooks/useConnectionPushes.js';
import { connectionOutbound } from '../../../../src/renderer/features/connections/lib/connection-outbound.js';
import { openConnection } from '../../../../src/renderer/features/connections/lib/open-connection.js';
import { openConnectionResource } from '../../../../src/renderer/features/connections/lib/open-connection-resource.js';
import { liveBrokerStore } from '../../../../src/renderer/features/connections/live-broker-store.js';

import { AppProviders } from '../../support/app-providers.js';
import { fakeConnection } from './support/fake-connections.js';

const fakeBridge = asyncBridge as FakeBridge;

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

/** What each workspace has on disk. */
function onDisk(byWorkspace: Record<string, Connection[]>): void {
    vi.spyOn(asyncBridge.connection, 'list').mockImplementation(({ workspaceId }) =>
        Promise.resolve(success(byWorkspace[workspaceId] ?? [])),
    );
}

/** Goes to a workspace and waits for its list, named by its first connection. */
async function enter(workspaceId: string, name: string): Promise<void> {
    act(() => {
        shellStore.getState().setActiveWorkspace(workspaceId);
    });
    await listed(name);
}

async function listed(name: string): Promise<void> {
    await vi.waitFor(() => {
        expect(connectionsStore.getState().connections[0]?.name).toBe(name);
    });
}

function connect(connectionId: string): void {
    act(() => {
        connectionsStore.getState().setConnectionState(connectionId, 'open');
    });
}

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

        onDisk({
            events: [fakeConnection('echo', 'Echo')],
            orders: [fakeConnection('ping', 'Ping')],
        });
        render(<WorkspaceConnections />, { wrapper: AppProviders });
        await listed('Echo');
        connect('echo');
        await enter('orders', 'Ping');

        expect(connectionsStore.getState().states['echo']).toBe('open');

        await enter('events', 'Echo');

        expect(connectionsStore.getState().states['echo']).toBe('open');
        expect(connectionsStore.getState().openedAt['echo']).toBeDefined();
        expect(close).not.toHaveBeenCalled();
        expect(open).not.toHaveBeenCalled();
    });

    /** An imported connection takes the name of its server: two workspaces can hold one id. */
    it('lets go of the socket another workspace holds under an id of the list', async () => {
        const close = vi.spyOn(asyncBridge.ws, 'close');
        const stop = vi.spyOn(asyncBridge.record, 'stop');

        onDisk({
            events: [fakeConnection('production', 'Events production')],
            orders: [fakeConnection('production', 'Orders production')],
        });
        render(<WorkspaceConnections />, { wrapper: AppProviders });
        await listed('Events production');
        connect('production');
        act(() => {
            connectionsStore.getState().setRecording('production', { active: true, entries: 3 });
        });
        await enter('orders', 'Orders production');

        expect(close).toHaveBeenCalledWith({ connectionId: 'production' });
        expect(stop).toHaveBeenCalledWith({ connectionId: 'production' });
        expect(connectionsStore.getState().states).toEqual({});
        expect(connectionsStore.getState().openedAt).toEqual({});
        expect(connectionsStore.getState().recordings).toEqual({});
        expect(connectionOutbound().targets()).toMatchObject([{ id: 'production', live: false }]);
    });

    it('hears nothing more from the socket it let go, until the next dial', async () => {
        const late = { connectionId: 'production', environmentId: null };
        const frame = { at: 1700000000000, data: 'late', direction: 'in' as const };

        onDisk({
            events: [fakeConnection('production', 'Events')],
            orders: [fakeConnection('production', 'Orders')],
        });
        render(<WorkspaceConnections />, { wrapper: AppProviders });
        renderHook(
            () => {
                useConnectionPushes();
            },
            { wrapper: AppProviders },
        );
        await listed('Events');
        connect('production');
        await enter('orders', 'Orders');
        act(() => {
            openConnection(fakeConnection('production', 'Orders'), { workspaceId: 'orders' });
        });
        /** The one the tab of the workspace entered is filed under. */
        const resource = openConnectionResource('production') ?? '';

        act(() => {
            fakeBridge.emitActivity({ ...late, records: [frame] });
            fakeBridge.emitState({ connectionId: 'production', state: 'closed' });
            activityStore.getState().flushActivity();
        });

        expect(resource).toContain('/orders/');
        expect(connectionsStore.getState().states).toEqual({});
        expect(activityStore.getState().entries[resource]).toBeUndefined();

        act(() => {
            fakeBridge.emitState({ connectionId: 'production', state: 'connecting' });
            fakeBridge.emitState({ connectionId: 'production', state: 'open' });
            activityStore.getState().flushActivity();
        });

        expect(connectionsStore.getState().states['production']).toBe('open');
        expect(activityStore.getState().entries[resource]).toHaveLength(1);
    });

    /** What a broker granted one is nothing it ever said of the other. */
    it('forgets what the broker told the one it let go', async () => {
        onDisk({
            events: [fakeConnection('production', 'Events')],
            orders: [fakeConnection('production', 'Orders')],
        });
        render(<WorkspaceConnections />, { wrapper: AppProviders });
        await listed('Events');
        connect('production');
        liveBrokerStore.getState().hear({
            connectionId: 'production',
            environmentId: null,
            records: [],
            subscriptions: [
                { destination: 'plant/#', filter: 'plant/#', id: 1, outcome: 'subscribed', qos: 1 },
            ],
        });
        await enter('orders', 'Orders');

        expect(liveBrokerStore.getState().byConnection['production']).toBeUndefined();
    });

    it('dials the namesake of the workspace entered when it asks to be dialled', async () => {
        const open = vi.spyOn(asyncBridge.ws, 'open');
        const orders = { ...fakeConnection('production', 'Orders'), autoConnect: true };

        onDisk({ events: [fakeConnection('production', 'Events')], orders: [orders] });
        render(<WorkspaceConnections />, { wrapper: AppProviders });
        await listed('Events');
        connect('production');
        act(() => {
            envStore.setState({ readWorkspaceId: 'orders' });
            shellStore.getState().setActiveWorkspace('orders');
            openConnection(orders, { workspaceId: 'orders' });
        });

        await vi.waitFor(() => {
            expect(open).toHaveBeenCalledWith(expect.objectContaining({ workspaceId: 'orders' }));
        });
    });
});
