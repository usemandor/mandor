import { envStore } from '@mandor/env';
import { ROOT_GROUP_ID } from '@mandor/ipc';
import { shellStore } from '@mandor/shell';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../../../src/renderer/app/async-bridge.js';
import { connectionsStore } from '../../../../../src/renderer/features/connections/connections-store.js';
import { openRestoredConnections } from '../../../../../src/renderer/features/connections/lib/open-restored-connections.js';
import { fakeConnection } from '../support/fake-connections.js';

function dialling(id: string) {
    return { ...fakeConnection(id, id), autoConnect: true };
}

/** The way the workspace loads them: into the store first, then the wait for their tabs. */
function load(connections: ReturnType<typeof fakeConnection>[]): () => void {
    connectionsStore.getState().setConnections(connections);

    return openRestoredConnections(connections);
}

function showTab(id: string): void {
    shellStore.getState().openTab(ROOT_GROUP_ID, {
        id,
        kind: 'connection',
        resource: `mandor://local-apis/events/connection/${id}`,
    });
}

beforeEach(() => {
    vi.restoreAllMocks();
    connectionsStore.getState().reset();
    envStore.getState().reset();
    envStore.setState({ readWorkspaceId: 'events' });
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local APIs', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
});

describe('dialling the connections a window came back with', () => {
    it('dials the connection that asked for it when its tab is on screen', async () => {
        const open = vi.spyOn(asyncBridge.ws, 'open');

        showTab('alpha');
        const off = load([dialling('alpha')]);

        await vi.waitFor(() => {
            expect(open).toHaveBeenCalledTimes(1);
        });
        expect(open).toHaveBeenCalledWith(expect.objectContaining({ connectionId: 'alpha' }));
        off();
    });

    /** Coming back to a workspace reads its connections again: what is up is not dialled over. */
    it('does not dial again a connection this window already dialled', async () => {
        const open = vi.spyOn(asyncBridge.ws, 'open');

        connectionsStore.getState().setConnectionState('alpha', 'open');
        connectionsStore.getState().setConnectionState('beta', 'closed');
        connectionsStore.getState().setConnectionError('gamma', 'ws-open-failed');
        showTab('alpha');
        showTab('beta');
        showTab('gamma');
        showTab('delta');

        // `delta` was never dialled: once it goes out, the ones before it would have too.
        const off = load(['alpha', 'beta', 'gamma', 'delta'].map(dialling));

        await vi.waitFor(() => {
            expect(open).toHaveBeenCalledWith(expect.objectContaining({ connectionId: 'delta' }));
        });
        expect(open).toHaveBeenCalledTimes(1);
        off();
    });

    it('leaves closed the connection whose file did not ask to be dialled', () => {
        const open = vi.spyOn(asyncBridge.ws, 'open');

        showTab('beta');
        const off = load([fakeConnection('beta', 'beta')]);

        expect(open).not.toHaveBeenCalled();
        off();
    });

    it('waits for the tab and dials the connection then, once', async () => {
        const open = vi.spyOn(asyncBridge.ws, 'open');
        const off = load([dialling('alpha')]);

        expect(open).not.toHaveBeenCalled();

        showTab('alpha');
        showTab('other');

        await vi.waitFor(() => {
            expect(open).toHaveBeenCalledTimes(1);
        });
        off();
    });

    it('dials nothing while the window has no workspace', () => {
        const open = vi.spyOn(asyncBridge.ws, 'open');

        shellStore.setState({ activeWorkspaceId: null });
        showTab('alpha');
        const off = load([dialling('alpha')]);

        expect(open).not.toHaveBeenCalled();
        off();
    });

    /** A connection that pinned none dials with the choice of the window: that has to be known. */
    it('waits for the environments of the workspace, and dials with the choice of the window', async () => {
        const open = vi.spyOn(asyncBridge.ws, 'open');

        envStore.setState({ readWorkspaceId: null });
        showTab('alpha');
        const off = load([dialling('alpha')]);

        expect(open).not.toHaveBeenCalled();

        envStore.setState({ activeEnvironmentIds: { events: 'dev' }, readWorkspaceId: 'events' });

        await vi.waitFor(() => {
            expect(open).toHaveBeenCalledWith(expect.objectContaining({ environmentId: 'dev' }));
        });
        off();
    });

    /** The sidebar edits a connection whose tab is not open yet. */
    it('leaves closed the connection that stopped asking before its tab showed up', () => {
        const open = vi.spyOn(asyncBridge.ws, 'open');
        const off = load([dialling('alpha')]);

        connectionsStore.getState().setConnections([fakeConnection('alpha', 'alpha')]);
        showTab('alpha');

        expect(open).not.toHaveBeenCalled();
        off();
    });

    it('dials with what the connection says when it is dialled, not when it was read', async () => {
        const open = vi.spyOn(asyncBridge.ws, 'open');
        const off = load([dialling('alpha')]);

        connectionsStore
            .getState()
            .setConnections([{ ...dialling('alpha'), url: 'ws://127.0.0.1:9090/changed' }]);
        showTab('alpha');

        await vi.waitFor(() => {
            expect(open.mock.lastCall?.[0]).toMatchObject({
                template: { url: 'ws://127.0.0.1:9090/changed' },
            });
        });
        off();
    });

    it('does not dial a connection that was removed before its tab showed up', () => {
        const open = vi.spyOn(asyncBridge.ws, 'open');
        const off = load([dialling('alpha')]);

        connectionsStore.getState().setConnections([]);
        showTab('alpha');

        expect(open).not.toHaveBeenCalled();
        off();
    });

    it('lets go of what never matched when the cleanup runs', () => {
        const open = vi.spyOn(asyncBridge.ws, 'open');
        const off = load([dialling('alpha')]);

        off();
        showTab('alpha');

        expect(open).not.toHaveBeenCalled();
    });
});
