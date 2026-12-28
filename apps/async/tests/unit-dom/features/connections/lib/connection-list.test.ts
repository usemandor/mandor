import { failure, success, type Empty, type Result } from '@mandor/ipc';
import type { Connection } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../../../src/renderer/app/async-bridge.js';
import { connectionsStore } from '../../../../../src/renderer/features/connections/connections-store.js';
import { createConnection } from '../../../../../src/renderer/features/connections/lib/create-connection.js';
import { deleteConnection } from '../../../../../src/renderer/features/connections/lib/delete-connection.js';
import { fakeConnection } from '../support/fake-connections.js';

const SCOPE = { workspaceId: 'events' };
const BORN = fakeConnection('born', 'Born');

beforeEach(() => {
    vi.restoreAllMocks();
    connectionsStore.getState().reset();
    shellStore.getState().reset();
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
});

/** `connection-list`: the one queue makings and deletions of connections go through. */
describe('a deletion asked over a connection still being made', () => {
    it('is never sent when the making is refused, and brings nothing back', async () => {
        const made = Promise.withResolvers<Result<Connection>>();
        const remove = vi
            .spyOn(asyncBridge.connection, 'delete')
            .mockResolvedValue(success<Empty>({}));
        const refusedDeletion = vi.fn();

        vi.spyOn(asyncBridge.connection, 'create').mockReturnValue(made.promise);

        const creating = createConnection(SCOPE, BORN, vi.fn());
        const deleting = deleteConnection(SCOPE, BORN.id, refusedDeletion);

        expect(connectionsStore.getState().connections).toEqual([]);
        made.resolve(failure('fs-write', 'no'));
        await Promise.all([creating, deleting]);

        expect(remove).not.toHaveBeenCalled();
        expect(refusedDeletion).not.toHaveBeenCalled();
        expect(connectionsStore.getState()).toMatchObject({ connections: [], pending: [] });
    });
});
