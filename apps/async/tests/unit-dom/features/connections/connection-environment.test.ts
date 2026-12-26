import { envStore } from '@mandor/env';
import { failure, success } from '@mandor/ipc';
import type { FakeBridge } from '@mandor/ipc/testing';
import type { Connection } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../../src/renderer/app/async-bridge.js';
import { connectionsStore } from '../../../../src/renderer/features/connections/connections-store.js';
import {
    scheduleConnectionWrite,
    settlePendingConnectionWrites,
} from '../../../../src/renderer/features/connections/lib/pending-connection-write.js';
import { updateConnectionEnvironment } from '../../../../src/renderer/features/connections/lib/update-connection-environment.js';

import { fakeConnection } from './support/fake-connections.js';

const fakeBridge = asyncBridge as FakeBridge;
const SCOPE = { originId: 'local', workspaceId: 'events' };

/** When a spy was called relative to the others, which is what «close, then open» means here. */
function order(spy: { mock: { invocationCallOrder: number[] } }): number {
    return spy.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY;
}

beforeEach(() => {
    vi.restoreAllMocks();
    connectionsStore.getState().reset();
    envStore.getState().reset();
});

/** A write a test left refused goes out to the double, so no other test carries it. */
afterEach(async () => {
    vi.restoreAllMocks();
    await settlePendingConnectionWrites();
});

/** A live connection that pinned `own`, with the window on `dev`; what saving `next` does. */
async function saveLive(own: string | null, next: string | null) {
    const connection = { ...fakeConnection('alpha', 'Gateway'), environmentId: own };
    const saved = { ...connection, environmentId: next };
    const close = vi.spyOn(fakeBridge.ws, 'close');
    const open = vi.spyOn(fakeBridge.ws, 'open');

    envStore.setState({ activeEnvironmentIds: { events: 'dev' } });
    vi.spyOn(fakeBridge.connection, 'update').mockResolvedValue(success(saved));
    connectionsStore.getState().upsertConnection(connection);
    connectionsStore.getState().setConnectionState('alpha', 'open');
    await updateConnectionEnvironment(SCOPE, connection, next);

    return { close, open, saved };
}

describe('the environment selected by a connection', () => {
    it('persists the explicit environment and updates the stored connection', async () => {
        const connection = fakeConnection('alpha', 'Gateway');
        const saved = { ...connection, environmentId: 'staging' };
        const update = vi.spyOn(fakeBridge.connection, 'update').mockResolvedValue(success(saved));

        await updateConnectionEnvironment(SCOPE, connection, 'staging');

        expect(update).toHaveBeenCalledWith({
            ...SCOPE,
            changes: { environmentId: 'staging' },
            connectionId: 'alpha',
        });
        expect(connectionsStore.getState().connections).toContainEqual(saved);
    });

    /**
     * The URL and the headers of the handshake were resolved with the old environment, so a
     * socket that stays up is a socket resolved against what the user just stopped choosing.
     */
    it('reopens a live connection with the environment it just chose', async () => {
        const connection = fakeConnection('alpha', 'Gateway');
        const saved = { ...connection, environmentId: 'staging' };
        const close = vi.spyOn(fakeBridge.ws, 'close');
        const open = vi.spyOn(fakeBridge.ws, 'open');

        vi.spyOn(fakeBridge.connection, 'update').mockResolvedValue(success(saved));
        connectionsStore.getState().upsertConnection(connection);
        connectionsStore.getState().setConnectionState('alpha', 'open');
        await updateConnectionEnvironment(SCOPE, connection, 'staging');

        expect(close).toHaveBeenCalledWith({ connectionId: 'alpha' });
        expect(open).toHaveBeenCalledWith(
            expect.objectContaining({ connectionId: 'alpha', environmentId: 'staging' }),
        );
        expect(order(close)).toBeLessThan(order(open));
    });

    /** One waiting for its next attempt would dial again with what the old environment resolved. */
    it.each(['open', 'connecting', 'reconnecting'] as const)(
        'closes and opens again a connection that is %s',
        async (state) => {
            const connection = fakeConnection('alpha', 'Gateway');
            const close = vi.spyOn(fakeBridge.ws, 'close');
            const open = vi.spyOn(fakeBridge.ws, 'open');

            vi.spyOn(fakeBridge.connection, 'update').mockResolvedValue(
                success({ ...connection, environmentId: 'staging' }),
            );
            connectionsStore.getState().upsertConnection(connection);
            connectionsStore.getState().setConnectionState('alpha', state);
            await updateConnectionEnvironment(SCOPE, connection, 'staging');

            expect(close).toHaveBeenCalledWith({ connectionId: 'alpha' });
            expect(open).toHaveBeenCalledWith(
                expect.objectContaining({ environmentId: 'staging' }),
            );
            expect(order(close)).toBeLessThan(order(open));
        },
    );

    it.each([
        ['pins the one that already ruled', null, 'dev'],
        ['goes back to the window on the same one', 'dev', null],
    ])('only saves when a live connection %s', async (_name, own, next) => {
        const { close, open, saved } = await saveLive(own, next);

        expect(connectionsStore.getState().connections).toContainEqual(saved);
        expect(close).not.toHaveBeenCalled();
        expect(open).not.toHaveBeenCalled();
    });

    it('reopens with the one of the window when a live connection goes back to it', async () => {
        const { close, open } = await saveLive('prod', null);

        expect(close).toHaveBeenCalledWith({ connectionId: 'alpha' });
        expect(open).toHaveBeenCalledWith(expect.objectContaining({ environmentId: 'dev' }));
    });

    it('opens nothing when the connection was not live', async () => {
        const connection = fakeConnection('alpha', 'Gateway');
        const close = vi.spyOn(fakeBridge.ws, 'close');
        const open = vi.spyOn(fakeBridge.ws, 'open');

        vi.spyOn(fakeBridge.connection, 'update').mockResolvedValue(
            success({ ...connection, environmentId: 'staging' }),
        );
        connectionsStore.getState().upsertConnection(connection);
        await updateConnectionEnvironment(SCOPE, connection, 'staging');

        expect(close).not.toHaveBeenCalled();
        expect(open).not.toHaveBeenCalled();
    });

    it('persists null when the connection stops resolving against any environment', async () => {
        const connection = { ...fakeConnection('alpha', 'Gateway'), environmentId: 'staging' };
        const saved = { ...connection, environmentId: null };
        const update = vi.spyOn(fakeBridge.connection, 'update').mockResolvedValue(success(saved));

        await updateConnectionEnvironment(SCOPE, connection, null);

        expect(update).toHaveBeenCalledWith({
            ...SCOPE,
            changes: { environmentId: null },
            connectionId: 'alpha',
        });
    });
});

type Update = Parameters<typeof fakeBridge.connection.update>[0];

/** The file of the connection: every update lands on what the last one left. */
function diskOf(start: Connection) {
    let disk = start;

    return ({ changes }: Update) => {
        disk = {
            ...disk,
            ...(changes.url === undefined ? {} : { url: changes.url }),
            ...(changes.environmentId === undefined
                ? {}
                : { environmentId: changes.environmentId }),
        };

        return Promise.resolve(success(disk));
    };
}

/** A live connection with a url just typed, still waiting for the typing to stop. */
function typedOver() {
    const connection = fakeConnection('alpha', 'Gateway');

    connectionsStore.getState().upsertConnection(connection);
    connectionsStore.getState().setConnectionState('alpha', 'open');
    scheduleConnectionWrite(SCOPE, connection, { url: 'ws://nuevo' });

    return { connection, typed: { ...connection, url: 'ws://nuevo' } };
}

function shown(): Connection | undefined {
    return connectionsStore.getState().connections[0];
}

describe('choosing an environment with an edit of the connection still on its way', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('writes the typing first, so the window and the socket keep it', async () => {
        const open = vi.spyOn(fakeBridge.ws, 'open');
        const { connection, typed } = typedOver();

        vi.spyOn(fakeBridge.connection, 'update').mockImplementation(diskOf(connection));
        await updateConnectionEnvironment(SCOPE, typed, 'staging');

        expect(shown()).toMatchObject({ url: 'ws://nuevo', environmentId: 'staging' });
        expect(open.mock.calls.at(-1)?.[0]).toMatchObject({ template: { url: 'ws://nuevo' } });
    });

    it('waits for a write already sent to main', async () => {
        vi.useFakeTimers();

        const { connection, typed } = typedOver();
        const disk = diskOf(connection);
        let release: () => void = () => undefined;
        const update = vi
            .spyOn(fakeBridge.connection, 'update')
            .mockImplementation(disk)
            .mockImplementationOnce(
                (request) =>
                    new Promise((resolve) => {
                        release = () => {
                            resolve(disk(request));
                        };
                    }),
            );

        await vi.advanceTimersByTimeAsync(400);

        const chosen = updateConnectionEnvironment(SCOPE, typed, 'staging');

        await vi.advanceTimersByTimeAsync(0);
        expect(update).toHaveBeenCalledTimes(1);
        release();
        await chosen;

        expect(shown()).toMatchObject({ url: 'ws://nuevo', environmentId: 'staging' });
    });

    it('chooses nothing when the typing did not reach the file, and keeps it on screen', async () => {
        const update = vi
            .spyOn(fakeBridge.connection, 'update')
            .mockResolvedValue(failure('fs-write', 'full'));
        const { typed } = typedOver();

        await updateConnectionEnvironment(SCOPE, typed, 'staging');

        expect(update).toHaveBeenCalledTimes(1);
        expect(update.mock.calls[0]?.[0].changes).toMatchObject({ url: 'ws://nuevo' });
        expect(shown()).toMatchObject({ url: 'ws://nuevo', environmentId: null });
        expect(connectionsStore.getState().faults['alpha']?.code).toBe('fs-write');
    });
});
