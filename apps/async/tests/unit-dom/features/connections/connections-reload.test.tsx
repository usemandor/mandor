import { success, type Empty, type Result } from '@mandor/ipc';
import type { FakeBridge } from '@mandor/ipc/testing';
import type { Connection } from '@mandor/schema';
import { bridge, shellStore } from '@mandor/shell';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../../src/renderer/app/async-bridge.js';
import {
    connectionsStore,
    WorkspaceConnections,
} from '../../../../src/renderer/features/connections/index.js';
import {
    scheduleConnectionWrite,
    settlePendingConnectionWrites,
} from '../../../../src/renderer/features/connections/lib/pending-connection-write.js';
import { connectionResource } from '../../../../src/renderer/features/connections/lib/connection-resource.js';
import { connectionTitle } from '../../../../src/renderer/features/connections/connection-tab-kind.js';
import { createConnection } from '../../../../src/renderer/features/connections/lib/create-connection.js';
import { deleteConnection } from '../../../../src/renderer/features/connections/lib/delete-connection.js';
import { reloadConnections } from '../../../../src/renderer/features/connections/lib/reload-connections.js';

import { AppProviders } from '../../support/app-providers.js';
import { fakeConnection } from './support/fake-connections.js';

const ECHO = fakeConnection('echo', 'Echo');
const SCOPE = { workspaceId: 'events' };

type Changed = Parameters<FakeBridge['emitRepoChanged']>[0]['changes'][number];

let calls: string[];

beforeEach(() => {
    vi.restoreAllMocks();
    calls = [];
    connectionsStore.getState().reset();
    shellStore.getState().reset();
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
    vi.spyOn(asyncBridge.connection, 'list').mockImplementation(() => {
        calls.push('list');

        return Promise.resolve(success([ECHO]));
    });
    vi.spyOn(asyncBridge.connection, 'update').mockImplementation(() => {
        calls.push('update');

        return Promise.resolve(success(ECHO));
    });
});

afterEach(async () => {
    cleanup();
    await settlePendingConnectionWrites();
    shellStore.getState().reset();
});

describe('reading the connections again because their files changed on disk', () => {
    it('sends what was typed first, so the read never erases the typing', async () => {
        scheduleConnectionWrite(SCOPE, ECHO, { url: 'ws://example.test/moved' });

        await reloadConnections(SCOPE);

        expect(calls).toEqual(['update', 'list']);
    });

    /** A write of the workspace left behind lists its connections again, last of all. */
    it('leaves the open workspace alone when another is read again', async () => {
        const other = fakeConnection('other', 'Other');

        connectionsStore.getState().setConnections([other]);

        await reloadConnections({ workspaceId: 'left' });

        expect(connectionsStore.getState().connections).toEqual([other]);
    });

    it('only reads when nothing was typed', async () => {
        await reloadConnections(SCOPE);

        expect(calls).toEqual(['list']);
    });

    it('drops what it read of a connection typed into while it was reading', async () => {
        const other = fakeConnection('other', 'Other');
        let release: () => void = () => undefined;

        vi.mocked(asyncBridge.connection.list).mockImplementation(
            () =>
                new Promise((resolve) => {
                    calls.push('list');
                    release = () => {
                        resolve(success([ECHO, { ...other, url: 'ws://example.test/disk' }]));
                    };
                }),
        );
        connectionsStore.getState().setConnections([ECHO, other]);

        const reread = reloadConnections(SCOPE);

        await vi.waitFor(() => {
            expect(calls).toEqual(['list']);
        });
        scheduleConnectionWrite(SCOPE, ECHO, { url: 'ws://example.test/typed' });
        release();
        await reread;

        expect(connectionsStore.getState().connections.map(({ url }) => url)).toEqual([
            'ws://example.test/typed',
            'ws://example.test/disk',
        ]);
    });

    it('keeps what was created and leaves out what was removed while it was reading', async () => {
        const other = fakeConnection('other', 'Other');
        const born = fakeConnection('born', 'Born');
        const answer =
            Promise.withResolvers<Awaited<ReturnType<typeof asyncBridge.connection.list>>>();

        vi.mocked(asyncBridge.connection.list).mockReturnValue(answer.promise);
        connectionsStore.getState().setConnections([ECHO, other]);

        const reread = reloadConnections(SCOPE);

        connectionsStore.getState().removeConnection(other.id);
        connectionsStore.getState().upsertConnection(born);
        answer.resolve(success([ECHO, other]));
        await reread;

        expect(connectionsStore.getState().connections).toEqual([born, ECHO]);
    });

    it('keeps one still on its way, and leaves out one still on its way out', async () => {
        const born = fakeConnection('born', 'Born');
        const made = Promise.withResolvers<Result<Connection>>();
        const gone = Promise.withResolvers<Result<Empty>>();

        vi.spyOn(asyncBridge.connection, 'create').mockReturnValue(made.promise);
        vi.spyOn(asyncBridge.connection, 'delete').mockReturnValue(gone.promise);
        connectionsStore.getState().setConnections([ECHO]);
        const creating = createConnection(SCOPE, born, vi.fn());
        const deleting = deleteConnection(SCOPE, ECHO.id);

        await reloadConnections(SCOPE);

        expect(connectionsStore.getState().connections).toEqual([born]);
        made.resolve(success(born));
        gone.resolve(success({}));
        await Promise.all([creating, deleting]);
    });

    it('keeps what is live as it was', async () => {
        connectionsStore.getState().setConnections([ECHO]);
        connectionsStore.getState().setConnectionState('echo', 'open');

        await reloadConnections(SCOPE);

        expect(connectionsStore.getState().states['echo']).toBe('open');
    });
});

/** Nothing on screen could close that socket any more, and the broker would keep delivering. */
describe('a connection somebody else deleted while it was open', () => {
    it('leaves its tab the name it had, until the connection is back with one of its own', async () => {
        const other = fakeConnection('other', 'Other');
        const resource = connectionResource('local', SCOPE.workspaceId, other.id);

        connectionsStore.getState().setConnections([ECHO, other]);
        await reloadConnections(SCOPE);

        expect(connectionsStore.getState().connections).toEqual([ECHO]);
        expect(connectionTitle(resource)).toBe('Other');

        vi.mocked(asyncBridge.connection.list).mockResolvedValue(
            success([ECHO, { ...other, name: 'Back' }]),
        );
        await reloadConnections(SCOPE);

        expect(connectionTitle(resource)).toBe('Back');
    });

    const LOST = fakeConnection('lost', 'Lost');

    it('hangs it up and stops its recording, and leaves the others alone', async () => {
        const close = vi.spyOn(asyncBridge.ws, 'close');
        const stop = vi.spyOn(asyncBridge.record, 'stop');

        connectionsStore.getState().setConnections([ECHO, LOST]);
        connectionsStore.getState().setRecording('lost', { active: true, entries: 3 });
        connectionsStore.getState().setRevivable('lost', true);

        await reloadConnections(SCOPE);

        expect(close.mock.calls).toEqual([[{ connectionId: 'lost' }]]);
        expect(stop.mock.calls).toEqual([[{ connectionId: 'lost' }]]);
        expect(connectionsStore.getState().revivable).toEqual({});
    });

    it('waits for main when this window is the one deleting it', async () => {
        const gone = Promise.withResolvers<Result<Empty>>();
        const close = vi.spyOn(asyncBridge.ws, 'close');

        vi.spyOn(asyncBridge.connection, 'delete').mockReturnValue(gone.promise);
        connectionsStore.getState().setConnections([ECHO]);
        const deleting = deleteConnection(SCOPE, ECHO.id);

        await reloadConnections(SCOPE);

        expect(close).not.toHaveBeenCalled();
        gone.resolve(success({}));
        await deleting;
    });
});

describe('the connections the window shows when files change under it', () => {
    function push(entity: Changed): void {
        act(() => {
            (bridge as FakeBridge).emitRepoChanged({ changes: [entity] });
        });
    }

    async function mounted(): Promise<void> {
        render(<WorkspaceConnections />, { wrapper: AppProviders });
        await waitFor(() => {
            expect(calls).toEqual(['list']);
        });
        calls.length = 0;
    }

    it('reads them again when a connection of the workspace changed', async () => {
        await mounted();

        push({ area: 'connection', workspaceId: 'events', id: 'echo' });

        await waitFor(() => {
            expect(calls).toEqual(['list']);
        });
    });

    it('leaves them alone for another workspace or another kind of file', async () => {
        await mounted();

        push({ area: 'connection', workspaceId: 'otro', id: 'echo' });
        push({ area: 'environment', workspaceId: 'events', id: 'prod' });

        expect(calls).toEqual([]);
    });
});
