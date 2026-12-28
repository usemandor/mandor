import { failure, ROOT_GROUP_ID, success, type Empty, type Result } from '@mandor/ipc';
import { selectGroupOfTab, shellStore } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../../../src/renderer/app/async-bridge.js';
import { connectionsStore } from '../../../../../src/renderer/features/connections/connections-store.js';
import { deleteConnection } from '../../../../../src/renderer/features/connections/lib/delete-connection.js';
import { scheduleConnectionWrite } from '../../../../../src/renderer/features/connections/lib/pending-connection-write.js';
import { selectFaultFor } from '../../../../../src/renderer/features/connections/selectors.js';
import { fakeConnection } from '../support/fake-connections.js';

const SCOPE = { workspaceId: 'events' };

beforeEach(() => {
    vi.restoreAllMocks();
    connectionsStore.getState().reset();
    shellStore.getState().reset();
    connectionsStore.getState().upsertConnection(fakeConnection('echo', 'Echo'));
    shellStore.getState().openTab(ROOT_GROUP_ID, {
        id: 'echo',
        kind: 'connection',
        resource: 'mandor://local-apis/events/connection/echo',
    });
});

describe('deleting a connection', () => {
    it('asks main to delete the connection of the workspace', async () => {
        const remove = vi.spyOn(asyncBridge.connection, 'delete').mockResolvedValue(success({}));

        await deleteConnection(SCOPE, 'echo');

        expect(remove).toHaveBeenCalledWith({ connectionId: 'echo', workspaceId: 'events' });
    });

    it('takes the connection out of the window, and its tab with it, before main answers', async () => {
        const answer = Promise.withResolvers<Result<Empty>>();

        vi.spyOn(asyncBridge.connection, 'delete').mockReturnValue(answer.promise);

        const deleted = deleteConnection(SCOPE, 'echo');

        expect(connectionsStore.getState().connections).toEqual([]);
        expect(selectGroupOfTab(shellStore.getState(), 'echo')).toBeNull();
        answer.resolve(success({}));
        await deleted;

        expect(connectionsStore.getState().connections).toEqual([]);
        expect(selectGroupOfTab(shellStore.getState(), 'echo')).toBeNull();
    });

    it('closes no tab when the connection had none open', async () => {
        vi.spyOn(asyncBridge.connection, 'delete').mockResolvedValue(success({}));
        shellStore.getState().closeTab(ROOT_GROUP_ID, 'echo');

        await deleteConnection(SCOPE, 'echo');

        expect(connectionsStore.getState().connections).toEqual([]);
    });

    it('keeps what is live of it until main took the deletion', async () => {
        const answer = Promise.withResolvers<Result<Empty>>();

        vi.spyOn(asyncBridge.connection, 'delete').mockReturnValue(answer.promise);
        connectionsStore.getState().setConnectionState('echo', 'open');

        const deleted = deleteConnection(SCOPE, 'echo');

        expect(connectionsStore.getState().states['echo']).toBe('open');
        answer.resolve(success({}));
        await deleted;
        expect(connectionsStore.getState().states['echo']).toBeUndefined();
    });

    it('puts the connection and its tab back when main refuses, and says why on the connection', async () => {
        vi.spyOn(asyncBridge.connection, 'delete').mockResolvedValue(failure('unknown', 'locked'));
        vi.spyOn(asyncBridge.connection, 'list').mockResolvedValue(
            success([fakeConnection('echo', 'Echo')]),
        );

        await deleteConnection(SCOPE, 'echo');

        expect(connectionsStore.getState().connections).toHaveLength(1);
        expect(selectGroupOfTab(shellStore.getState(), 'echo')).toBe(ROOT_GROUP_ID);
        expect(selectFaultFor('echo')(connectionsStore.getState())?.code).toBe('unknown');
    });
});

describe('deleting a connection with a write still waiting', () => {
    const AFTER_THE_PAUSE = 1_000;
    const echo = fakeConnection('echo', 'Echo');

    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('writes nothing once it is gone, not even what was typed on the way', async () => {
        const update = vi.spyOn(asyncBridge.connection, 'update');

        vi.spyOn(asyncBridge.connection, 'delete').mockImplementation(() => {
            scheduleConnectionWrite(SCOPE, echo, { name: 'Later' });

            return Promise.resolve(success({}));
        });
        scheduleConnectionWrite(SCOPE, echo, { name: 'Typed' });

        await deleteConnection(SCOPE, 'echo');
        await vi.advanceTimersByTimeAsync(AFTER_THE_PAUSE);

        expect(update).not.toHaveBeenCalled();
        expect(connectionsStore.getState().connections).toEqual([]);
    });

    it('writes what was typed when main refuses the deletion, the newest on top', async () => {
        const update = vi.spyOn(asyncBridge.connection, 'update').mockResolvedValue(success(echo));

        vi.spyOn(asyncBridge.connection, 'delete').mockImplementation(() => {
            scheduleConnectionWrite(SCOPE, echo, { name: 'Later' });

            return Promise.resolve(failure('unknown', 'locked'));
        });
        vi.spyOn(asyncBridge.connection, 'list').mockResolvedValue(success([echo]));
        scheduleConnectionWrite(SCOPE, echo, { name: 'Typed', url: 'ws://typed' });

        await deleteConnection(SCOPE, 'echo');
        await vi.advanceTimersByTimeAsync(AFTER_THE_PAUSE);

        expect(update).toHaveBeenCalledExactlyOnceWith({
            ...SCOPE,
            connectionId: 'echo',
            changes: { name: 'Later', url: 'ws://typed' },
        });
    });
});
