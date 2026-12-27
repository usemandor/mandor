import { failure, success } from '@mandor/ipc';
import { selectActiveTabId, selectGroupOfTab, shellStore } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../../src/renderer/app/async-bridge.js';
import { connectionsStore } from '../../../../src/renderer/features/connections/index.js';
import { connectionOutbound } from '../../../../src/renderer/features/connections/lib/connection-outbound.js';

import { fakeConnection } from './support/fake-connections.js';

const OPERATION = {
    block: { query: 'subscription S { tick }', variables: '{}' },
    itemPath: 'ops/saludo',
    operationId: '7c2b0f6e-3f5a-4a53-9a39-6f3a3c1d8e11',
    origin: 'Saludo',
};

beforeEach(() => {
    vi.restoreAllMocks();
    connectionsStore.getState().reset();
    connectionsStore
        .getState()
        .setConnections([
            fakeConnection('alpha', 'Gateway'),
            { ...fakeConnection('beta', 'Billing'), environmentId: 'staging' },
        ]);
    shellStore.getState().reset();
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
});

afterEach(() => {
    connectionsStore.getState().reset();
    shellStore.getState().reset();
});

describe('the connections of this app as somewhere an item can go', () => {
    /** Whoever offers them reads the top of the list first, and what is up goes there. */
    it('lists the workspace with the live connections first', () => {
        connectionsStore.getState().setConnectionState('beta', 'open');

        expect(
            connectionOutbound()
                .targets()
                .map((target) => target.name),
        ).toEqual(['Billing', 'Gateway']);
    });

    it('says of each one what it is called, how it talks and where it dials', () => {
        expect(connectionOutbound().targets()[0]).toEqual({
            id: 'alpha',
            live: false,
            name: 'Gateway',
            transport: 'websocket',
            url: 'ws://127.0.0.1:8080/alpha',
        });
    });

    /** The operation leaves as the block the person wrote: main resolves the variables. */
    it('starts an operation through a live connection with the block and the item it came from', async () => {
        const open = vi.spyOn(asyncBridge.ws, 'open');
        const start = vi.spyOn(asyncBridge.ws, 'operationStart').mockResolvedValue(success({}));

        connectionsStore.getState().setConnectionState('alpha', 'open');

        expect(await connectionOutbound().startOperation('alpha', OPERATION)).toBe(true);
        expect(open).not.toHaveBeenCalled();
        expect(start).toHaveBeenCalledWith({
            block: OPERATION.block,
            connectionId: 'alpha',
            itemPath: 'ops/saludo',
            operationId: OPERATION.operationId,
            origin: 'Saludo',
            workspaceId: 'events',
        });
    });

    /** A live socket with no tab is one nobody can see or close. */
    it('gives a connection with no tab one in front, and leaves one that has it where it is', async () => {
        const shown = (): string | null => selectActiveTabId(shellStore.getState());

        vi.spyOn(asyncBridge.ws, 'operationStart').mockResolvedValue(success({}));
        connectionsStore.getState().setConnectionState('alpha', 'open');
        await connectionOutbound().startOperation('alpha', OPERATION);

        expect(shown()).toBe('alpha');

        await connectionOutbound().startOperation('beta', OPERATION);

        expect(shown()).toBe('beta');

        await connectionOutbound().startOperation('alpha', OPERATION);

        expect(shown()).toBe('beta');
    });

    /** Choosing a connection that is down is choosing to open it: what is sent follows the socket. */
    it('opens a connection that is down before it starts an operation through it', async () => {
        const open = vi.spyOn(asyncBridge.ws, 'open');
        const start = vi.spyOn(asyncBridge.ws, 'operationStart').mockResolvedValue(success({}));

        expect(await connectionOutbound().startOperation('beta', OPERATION)).toBe(true);
        expect(open).toHaveBeenCalledWith(
            expect.objectContaining({ connectionId: 'beta', environmentId: 'staging' }),
        );
        expect(start).toHaveBeenCalledWith(expect.objectContaining({ connectionId: 'beta' }));
    });

    /** Nothing goes through a connection waiting for its next attempt: choosing it dials now. */
    it('opens a connection that is reconnecting, and lists it as not up', async () => {
        const open = vi.spyOn(asyncBridge.ws, 'open');

        vi.spyOn(asyncBridge.ws, 'operationStart').mockResolvedValue(success({}));
        connectionsStore.getState().setConnectionState('alpha', 'reconnecting');

        expect(connectionOutbound().targets()[0]?.live).toBe(false);
        expect(await connectionOutbound().startOperation('alpha', OPERATION)).toBe(true);
        expect(open).toHaveBeenCalledWith(expect.objectContaining({ connectionId: 'alpha' }));
    });

    it('starts no operation when the socket refused to come up, or the connection is not here', async () => {
        const start = vi.spyOn(asyncBridge.ws, 'operationStart');

        vi.spyOn(asyncBridge.ws, 'open').mockResolvedValue(failure('ws-open-failed', 'refused'));

        expect(await connectionOutbound().startOperation('beta', OPERATION)).toBe(false);
        expect(await connectionOutbound().startOperation('gamma', OPERATION)).toBe(false);
        expect(start).not.toHaveBeenCalled();
        expect(connectionsStore.getState().faults['beta']?.code).toBe('ws-open-failed');
    });

    it('lands the refusal of main on the connection and says the operation did not start', async () => {
        connectionsStore.getState().setConnectionState('alpha', 'open');
        vi.spyOn(asyncBridge.ws, 'operationStart').mockResolvedValue(
            failure('ws-send-failed', 'down'),
        );

        expect(await connectionOutbound().startOperation('alpha', OPERATION)).toBe(false);
        expect(connectionsStore.getState().faults['alpha']?.code).toBe('ws-send-failed');
    });

    /** A new connection is born in the transport asked for and opens its tab, like the sidebar's. */
    it('makes a connection of the transport asked for and opens its tab', async () => {
        const create = vi
            .spyOn(asyncBridge.connection, 'create')
            .mockResolvedValue(
                success({ ...fakeConnection('gamma', 'New connection'), transport: 'graphql' }),
            );

        expect(
            await connectionOutbound().createTarget('graphql', 'New connection', () => undefined),
        ).toEqual({
            id: 'gamma',
            live: false,
            name: 'New connection',
            transport: 'graphql',
            url: 'ws://127.0.0.1:8080/gamma',
        });
        expect(create).toHaveBeenCalledWith(
            expect.objectContaining({ transport: 'graphql', workspaceId: 'events' }),
        );
        expect(selectGroupOfTab(shellStore.getState(), 'gamma')).not.toBeNull();
    });

    /** A sheet hands the item to a connection that has no tab yet. */
    it('opens the tab of the connection asked for, and nothing for one that is not there', () => {
        connectionOutbound().open('gone');
        connectionOutbound().open('beta');

        expect(selectGroupOfTab(shellStore.getState(), 'beta')).not.toBeNull();
        expect(selectGroupOfTab(shellStore.getState(), 'gone')).toBeNull();
    });

    it('tells the code and makes nothing when the connection could not be created', async () => {
        const notify = vi.fn();

        vi.spyOn(asyncBridge.connection, 'create').mockResolvedValue(failure('fs-write', 'disk'));

        expect(
            await connectionOutbound().createTarget('graphql', 'New connection', notify),
        ).toBeNull();
        expect(notify).toHaveBeenCalledWith('fs-write');
    });
});
