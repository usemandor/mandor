import { failure } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { deleteWorkspace } from '../src/delete-workspace.js';
import { workspacesStore } from '../src/workspaces-store.js';
import { listed } from './support/workspaces-page.js';

const EVENTS = listed('Events');
const ORDERS = listed('Orders');

function listedIds(): string[] {
    return workspacesStore.getState().workspaces.map(({ id }) => id);
}

beforeEach(() => {
    vi.restoreAllMocks();
    shellStore.getState().reset();
    shellStore.getState().setActiveWorkspace('events');
    workspacesStore.getState().setWorkspaces([EVENTS, ORDERS]);
});

describe('deleting a workspace (delete-workspace)', () => {
    it('takes it off the list and moves the window to one that is left', async () => {
        const onFailure = vi.fn();

        deleteWorkspace(EVENTS, onFailure);

        await vi.waitFor(() => {
            expect(listedIds()).toEqual(['orders']);
        });
        expect(shellStore.getState().activeWorkspaceId).toBe('orders');
        expect(onFailure).not.toHaveBeenCalled();
    });

    it('leaves everything as it was and says why when it could not be deleted', async () => {
        const onFailure = vi.fn();

        vi.spyOn(bridge.workspace, 'delete').mockResolvedValue(failure('fs-write', 'locked'));
        deleteWorkspace(EVENTS, onFailure);

        await vi.waitFor(() => {
            expect(onFailure).toHaveBeenCalledExactlyOnceWith('fs-write');
        });
        expect(listedIds()).toEqual(['events', 'orders']);
        expect(shellStore.getState().activeWorkspaceId).toBe('events');
    });
});
