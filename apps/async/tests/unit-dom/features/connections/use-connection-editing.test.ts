import { envStore } from '@mandor/env';
import { success } from '@mandor/ipc';
import type { FakeBridge } from '@mandor/ipc/testing';
import { createEnvironment } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { connectionsStore } from '../../../../src/renderer/features/connections/connections-store.js';
import { useConnectionEditing } from '../../../../src/renderer/features/connections/hooks/useConnectionEditing.js';
import { fakeConnection } from './support/fake-connections.js';

const CONNECTION = {
    ...fakeConnection('alpha', 'Echo'),
    url: 'ws://127.0.0.1:1',
} as never;
const ENVIRONMENT = createEnvironment({ id: 'local', name: 'local', variables: [] });
const SCOPE = { workspaceId: 'events' };

beforeEach(() => {
    vi.useFakeTimers();
    vi.restoreAllMocks();
    connectionsStore.getState().reset();
    envStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
});

afterEach(() => {
    vi.useRealTimers();
});

function editing(connection: typeof CONNECTION = CONNECTION, scope: typeof SCOPE | null = SCOPE) {
    return renderHook(() =>
        useConnectionEditing({ connection, environments: [ENVIRONMENT], scope }),
    ).result;
}

describe('the connection edits, saved on their own', () => {
    it('travels the url to disk once the typing stops', async () => {
        const fakeBridge = window.mandor as FakeBridge;
        const update = vi
            .spyOn(fakeBridge.connection, 'update')
            .mockResolvedValue(success(fakeConnection('alpha', 'Echo')));
        const { current } = editing();

        current.onUrlChange('ws://127.0.0.1:2');

        expect(update).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(400);

        expect(update).toHaveBeenCalledWith({
            ...SCOPE,
            changes: { url: 'ws://127.0.0.1:2' },
            connectionId: 'alpha',
        });
    });

    /** Saved at the pause, so nobody is told off half way through; shown whole once they leave. */
    it('keeps an address typed with no scheme as the one it is dialed with', async () => {
        const fakeBridge = window.mandor as FakeBridge;
        const update = vi
            .spyOn(fakeBridge.connection, 'update')
            .mockResolvedValue(success(fakeConnection('alpha', 'Echo')));

        editing().current.onUrlChange('localhost:2');
        await vi.advanceTimersByTimeAsync(400);

        const shown = connectionsStore.getState().connections[0];

        expect(shown?.url).toBe('localhost:2');
        expect(update).toHaveBeenCalledWith(
            expect.objectContaining({ changes: { url: 'ws://localhost:2' } }),
        );

        editing(shown as never).current.onUrlLeave();

        expect(connectionsStore.getState().connections[0]?.url).toBe('ws://localhost:2');
    });

    it('travels the url and the description in their own pause', async () => {
        const fakeBridge = window.mandor as FakeBridge;
        const update = vi
            .spyOn(fakeBridge.connection, 'update')
            .mockResolvedValue(success(fakeConnection('alpha', 'Echo')));
        const { current } = editing();

        current.onUrlChange('ws://127.0.0.1:2');
        current.onDescriptionChange('nueva');

        await vi.advanceTimersByTimeAsync(400);

        expect(update).toHaveBeenCalledWith({
            ...SCOPE,
            changes: { url: 'ws://127.0.0.1:2', description: 'nueva' },
            connectionId: 'alpha',
        });
    });

    /** A live socket reopens against the environment, so the choice does not wait for a pause. */
    it('writes the chosen environment at once', async () => {
        const fakeBridge = window.mandor as FakeBridge;
        const update = vi
            .spyOn(fakeBridge.connection, 'update')
            .mockResolvedValue(success(fakeConnection('alpha', 'Echo')));
        const { current } = editing();

        current.onEnvironmentChange(ENVIRONMENT.id);
        await vi.advanceTimersByTimeAsync(0);

        expect(update).toHaveBeenCalledWith({
            ...SCOPE,
            changes: { environmentId: ENVIRONMENT.id },
            connectionId: 'alpha',
        });
    });

    it('takes the environment of the connection away with null', async () => {
        const fakeBridge = window.mandor as FakeBridge;
        const update = vi
            .spyOn(fakeBridge.connection, 'update')
            .mockResolvedValue(success(fakeConnection('alpha', 'Echo')));
        const pinned = { ...fakeConnection('alpha', 'Echo'), environmentId: 'local' } as never;
        const { current } = editing(pinned);

        current.onEnvironmentChange(null);
        await vi.advanceTimersByTimeAsync(0);

        expect(update).toHaveBeenCalledWith({
            ...SCOPE,
            changes: { environmentId: null },
            connectionId: 'alpha',
        });
    });

    it('resolves against the environment of the window when the connection pinned none', () => {
        envStore.setState({ activeEnvironmentIds: { events: 'local' } });

        expect(editing().current.environment?.id).toBe('local');
    });

    it('writes nothing when the edit carries no change at all', async () => {
        const fakeBridge = window.mandor as FakeBridge;
        const update = vi.spyOn(fakeBridge.connection, 'update');
        const { current } = editing();

        current.onUrlChange('ws://127.0.0.1:1');
        current.onDescriptionChange('');

        await vi.advanceTimersByTimeAsync(400);

        expect(update).not.toHaveBeenCalled();
    });

    it('tells the failure on the connection when main refuses the write', async () => {
        const fakeBridge = window.mandor as FakeBridge;

        vi.spyOn(fakeBridge.connection, 'update').mockResolvedValue({
            ok: false,
            error: { code: 'fs-write', message: 'busy' },
        });
        const { current } = editing();

        current.onUrlChange('ws://127.0.0.1:2');

        await vi.advanceTimersByTimeAsync(400);

        expect(connectionsStore.getState().failure).toMatchObject({
            connectionId: 'alpha',
            fault: { code: 'fs-write' },
        });
    });

    it('leaves the record alone without a workspace to write in', async () => {
        const fakeBridge = window.mandor as FakeBridge;
        const update = vi.spyOn(fakeBridge.connection, 'update');
        const { current } = editing(CONNECTION, null);

        current.onUrlChange('ws://127.0.0.1:2');

        await vi.advanceTimersByTimeAsync(400);

        expect(update).not.toHaveBeenCalled();
    });
});
