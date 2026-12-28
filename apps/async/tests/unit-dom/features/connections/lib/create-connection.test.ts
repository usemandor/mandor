import { failure, success } from '@mandor/ipc';
import { shellStore } from '@mandor/shell';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../../../src/renderer/app/async-bridge.js';
import { connectionsStore } from '../../../../../src/renderer/features/connections/connections-store.js';
import { createConnection } from '../../../../../src/renderer/features/connections/lib/create-connection.js';
import { fakeConnection } from '../support/fake-connections.js';

const SCOPE = { workspaceId: 'events' };
const ECHO = fakeConnection('echo', 'Echo');

beforeEach(() => {
    vi.restoreAllMocks();
    connectionsStore.getState().reset();
    shellStore.getState().reset();
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
});

function ids(): string[] {
    return connectionsStore.getState().connections.map((each) => each.id);
}

describe('creating a connection', () => {
    it('asks main to write it under its id in the workspace of the scope', async () => {
        const create = vi.spyOn(asyncBridge.connection, 'create').mockResolvedValue(success(ECHO));

        await createConnection(SCOPE, ECHO, vi.fn());

        expect(create).toHaveBeenCalledWith({
            id: 'echo',
            name: 'Echo',
            transport: 'websocket',
            url: ECHO.url,
            workspaceId: 'events',
        });
    });

    it('is on the list before main answers', async () => {
        vi.spyOn(asyncBridge.connection, 'create').mockResolvedValue(success(ECHO));

        const made = createConnection(SCOPE, ECHO, vi.fn());

        expect(ids()).toEqual(['echo']);
        await expect(made).resolves.toBe(true);
        expect(ids()).toEqual(['echo']);
    });

    it('is taken off the list when main refuses, and says why', async () => {
        const refused = vi.fn();

        vi.spyOn(asyncBridge.connection, 'create').mockResolvedValue(
            failure('unknown', 'disk full'),
        );

        await expect(createConnection(SCOPE, ECHO, refused)).resolves.toBe(false);
        expect(ids()).toEqual([]);
        expect(refused).toHaveBeenCalledExactlyOnceWith('unknown', undefined);
    });
});
