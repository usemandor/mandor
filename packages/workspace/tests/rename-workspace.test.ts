import { failure } from '@mandor/ipc';
import { bridge } from '@mandor/shell';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renameWorkspace } from '../src/rename-workspace.js';
import { workspacesStore } from '../src/workspaces-store.js';
import { listed } from './support/workspaces-page.js';

const ORDERS = listed('Orders');

function names(): string[] {
    return workspacesStore.getState().workspaces.map(({ name }) => name);
}

beforeEach(() => {
    vi.restoreAllMocks();
    workspacesStore.getState().setWorkspaces([ORDERS]);
});

describe('renaming a workspace (rename-workspace)', () => {
    it('shows the name once it is written', async () => {
        const rename = vi.spyOn(bridge.workspace, 'rename');

        renameWorkspace(ORDERS, 'Billing', vi.fn());

        expect(names()).toEqual(['Orders']);
        expect(rename).toHaveBeenCalledExactlyOnceWith({ id: 'orders', name: 'Billing' });
        await vi.waitFor(() => {
            expect(names()).toEqual(['Billing']);
        });
    });

    it('asks main for nothing when the name is the one it has', () => {
        const rename = vi.spyOn(bridge.workspace, 'rename');

        renameWorkspace(ORDERS, 'Orders', vi.fn());

        expect(rename).not.toHaveBeenCalled();
    });

    it('keeps the name it had and says why when it could not be written', async () => {
        const onFailure = vi.fn();

        vi.spyOn(bridge.workspace, 'rename').mockResolvedValue(failure('fs-write', 'locked'));
        renameWorkspace(ORDERS, 'Billing', onFailure);

        await vi.waitFor(() => {
            expect(onFailure).toHaveBeenCalledExactlyOnceWith('fs-write');
        });
        expect(names()).toEqual(['Orders']);
    });
});
