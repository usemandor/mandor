import { failure, success } from '@mandor/ipc';
import type { Connection } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../../../src/renderer/app/async-bridge.js';
import { connectionsStore } from '../../../../../src/renderer/features/connections/connections-store.js';
import { deleteConnection } from '../../../../../src/renderer/features/connections/lib/delete-connection.js';
import { loadConnections } from '../../../../../src/renderer/features/connections/lib/load-connections.js';
import {
    scheduleConnectionWrite,
    settlePendingConnectionWrites,
} from '../../../../../src/renderer/features/connections/lib/pending-connection-write.js';
import { updateConnectionEnvironment } from '../../../../../src/renderer/features/connections/lib/update-connection-environment.js';
import type { WorkspaceScope } from '../../../../../src/renderer/features/connections/lib/workspace-scope.js';

const SCOPE: WorkspaceScope = { workspaceId: 'payments' };

const CONNECTION: Connection = {
    id: 'alpha',
    name: 'Alpha',
    transport: 'websocket',
    url: 'ws://example.test/alpha',
    headers: [],
    environmentId: null,
};

beforeEach(() => {
    vi.restoreAllMocks();
});

/** What a test left refused goes out to a disk that takes it, so no other test carries it. */
afterEach(async () => {
    vi.restoreAllMocks();
    vi.spyOn(asyncBridge.connection, 'update').mockResolvedValue(success(CONNECTION));
    await settlePendingConnectionWrites();
    connectionsStore.getState().setConnections([]);
});

/** A file that takes what main takes: everything while it is up, and never a url it refuses. */
function disk() {
    const file: { down: boolean; badUrl: boolean; holds: Record<string, unknown> } = {
        down: false,
        badUrl: false,
        holds: {},
    };
    const update = vi.spyOn(asyncBridge.connection, 'update').mockImplementation(({ changes }) => {
        if (file.down || (file.badUrl && 'url' in changes)) {
            return Promise.resolve(failure('fs-write', 'no'));
        }

        Object.assign(file.holds, changes);

        return Promise.resolve(success({ ...CONNECTION, ...file.holds }));
    });

    return { file, update };
}

function onScreen(): Connection | undefined {
    return connectionsStore.getState().connections[0];
}

describe('the write a connection still owes the disk', () => {
    it('travels to main when it is settled, before the pause is over', async () => {
        const update = vi
            .spyOn(asyncBridge.connection, 'update')
            .mockResolvedValue(success(CONNECTION));

        scheduleConnectionWrite(SCOPE, CONNECTION, { url: 'ws://example.test/moved' });

        expect(update).not.toHaveBeenCalled();

        await settlePendingConnectionWrites();

        expect(update).toHaveBeenCalledWith({
            workspaceId: 'payments',
            connectionId: 'alpha',
            changes: { url: 'ws://example.test/moved' },
        });
    });

    it('carries every change the pause gathered, not only the last one', async () => {
        const update = vi
            .spyOn(asyncBridge.connection, 'update')
            .mockResolvedValue(success(CONNECTION));

        scheduleConnectionWrite(SCOPE, CONNECTION, { url: 'ws://example.test/moved' });
        scheduleConnectionWrite(SCOPE, CONNECTION, { description: '# Eco' });
        await settlePendingConnectionWrites();

        expect(update).toHaveBeenCalledOnce();
        expect(update).toHaveBeenCalledWith({
            workspaceId: 'payments',
            connectionId: 'alpha',
            changes: { url: 'ws://example.test/moved', description: '# Eco' },
        });
    });

    it('says a connection left without scripts as null, the one value main can clear them by', async () => {
        const update = vi
            .spyOn(asyncBridge.connection, 'update')
            .mockResolvedValue(success(CONNECTION));

        scheduleConnectionWrite(SCOPE, CONNECTION, { scripts: undefined });
        await settlePendingConnectionWrites();

        expect(update).toHaveBeenCalledWith({
            workspaceId: 'payments',
            connectionId: 'alpha',
            changes: { scripts: null },
        });
    });

    it('spends nothing when there is nothing pending', async () => {
        const update = vi.spyOn(asyncBridge.connection, 'update');

        await settlePendingConnectionWrites();

        expect(update).not.toHaveBeenCalled();
    });
});

describe('a change of a connection that main refuses', () => {
    const MOVED = 'ws://example.test/moved';

    /** The edit of the connection is scheduled and sent while its file takes nothing. */
    async function refusedUrl() {
        const { file, update } = disk();

        file.down = true;
        connectionsStore.getState().setConnections([CONNECTION]);
        scheduleConnectionWrite(SCOPE, CONNECTION, { url: MOVED });
        await settlePendingConnectionWrites();
        file.down = false;

        return { file, update };
    }

    /** Every failure told, in the order the window heard them. */
    function heard(): string[] {
        const codes: string[] = [];

        connectionsStore.subscribe(({ failure: told }, { failure: before }) => {
            if (told !== before && told !== undefined) {
                codes.push(told.fault.code);
            }
        });

        return codes;
    }

    it('is told once, however often it goes out again', async () => {
        const { file } = disk();
        const told = heard();

        file.down = true;
        connectionsStore.getState().setConnections([CONNECTION]);
        scheduleConnectionWrite(SCOPE, CONNECTION, { url: MOVED, description: '# Eco' });
        await settlePendingConnectionWrites();
        await settlePendingConnectionWrites();

        expect(told).toEqual(['fs-write']);
    });

    it('goes out again with the next edit', async () => {
        const { file } = await refusedUrl();

        scheduleConnectionWrite(SCOPE, CONNECTION, { description: '# Eco' });
        await settlePendingConnectionWrites();

        expect(file.holds).toEqual({ url: MOVED, description: '# Eco' });
    });

    it('goes out again when the queue is flushed', async () => {
        const { file } = await refusedUrl();

        await settlePendingConnectionWrites();

        expect(file.holds).toEqual({ url: MOVED });
    });

    it('does not keep the good fields typed in the same pause from the file', async () => {
        const { file } = disk();

        file.badUrl = true;
        scheduleConnectionWrite(SCOPE, CONNECTION, { url: 'http://no' });
        scheduleConnectionWrite(SCOPE, CONNECTION, { description: '# Eco' });
        await settlePendingConnectionWrites();

        expect(file.holds).toEqual({ description: '# Eco' });

        scheduleConnectionWrite(SCOPE, CONNECTION, { headers: [] });
        await settlePendingConnectionWrites();

        expect(file.holds).toEqual({ description: '# Eco', headers: [] });
    });

    it('stays on screen when the list is read again', async () => {
        const { file } = await refusedUrl();

        file.down = true;
        vi.spyOn(asyncBridge.connection, 'list').mockResolvedValue(success([CONNECTION]));
        await loadConnections(SCOPE);

        expect(onScreen()?.url).toBe(MOVED);
    });

    it('stays on screen when the environment is chosen over a field still refused', async () => {
        const { file } = disk();

        file.badUrl = true;
        connectionsStore.getState().setConnections([CONNECTION]);
        scheduleConnectionWrite(SCOPE, CONNECTION, { url: 'http://no' });
        await settlePendingConnectionWrites();
        await updateConnectionEnvironment(SCOPE, CONNECTION, 'staging');

        expect(file.holds).toEqual({ environmentId: 'staging' });
        expect(onScreen()).toMatchObject({ url: 'http://no', environmentId: 'staging' });
    });

    /** An imported connection takes the name of its server: two workspaces can list one id. */
    it('never reaches the connection of that id in another workspace', async () => {
        const { file, update } = await refusedUrl();
        const other: WorkspaceScope = { workspaceId: 'billing' };

        connectionsStore.getState().setConnections([]);
        vi.spyOn(asyncBridge.connection, 'list').mockResolvedValue(success([CONNECTION]));
        await loadConnections(other);

        expect(onScreen()?.url).toBe(CONNECTION.url);

        file.down = true;
        scheduleConnectionWrite(other, CONNECTION, { description: '# Eco' });
        update.mockClear();
        await settlePendingConnectionWrites();

        for (const [request] of update.mock.calls) {
            expect(request.workspaceId === 'billing' && 'url' in request.changes).toBe(false);
        }
    });

    it('is let go with the connection it was typed on', async () => {
        const { update } = await refusedUrl();

        vi.spyOn(asyncBridge.connection, 'delete').mockResolvedValue(success({}));
        await deleteConnection(SCOPE, CONNECTION.id);
        update.mockClear();
        await settlePendingConnectionWrites();

        expect(update).not.toHaveBeenCalled();
    });

    it('is let go when the connection is gone from the files', async () => {
        const { update } = await refusedUrl();

        vi.spyOn(asyncBridge.connection, 'list').mockResolvedValue(success([]));
        await loadConnections(SCOPE);
        update.mockClear();
        await settlePendingConnectionWrites();

        expect(update).not.toHaveBeenCalled();
    });
});
