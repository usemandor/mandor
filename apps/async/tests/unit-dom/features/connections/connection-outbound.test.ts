import { envStore } from '@mandor/env';
import { failure, success } from '@mandor/ipc';
import { selectActiveTabId, selectGroupOfTab, shellStore } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../../src/renderer/app/async-bridge.js';
import { connectionsStore } from '../../../../src/renderer/features/connections/index.js';
import { connectionOutbound } from '../../../../src/renderer/features/connections/lib/connection-outbound.js';

import { fakeConnection } from './support/fake-connections.js';

const FRAME = {
    event: 'Pedido creado',
    origin: 'Pedido creado',
    itemPath: null,
    template: '{ "id": "{{pedidoId}}" }',
};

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
    envStore.getState().reset();
    envStore.setState({ activeEnvironmentIds: { events: 'local' } });
    shellStore.getState().reset();
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
});

afterEach(() => {
    connectionsStore.getState().reset();
    envStore.getState().reset();
    shellStore.getState().reset();
});

describe('the connections of this app as somewhere a frame can go', () => {
    /** Whoever wrote the frame reads the top of the list first, and what is up goes there. */
    it('lists the workspace with the live connections first', () => {
        connectionsStore.getState().setConnectionState('beta', 'open');

        expect(
            connectionOutbound()
                .targets()
                .map((target) => target.name),
        ).toEqual(['Billing', 'Gateway']);
    });

    /** The one that chose none resolves against none, whatever the workspace has active. */
    it('says of each one the environment it will resolve against', () => {
        expect(connectionOutbound().targets()).toEqual([
            {
                environmentId: null,
                id: 'alpha',
                live: false,
                name: 'Gateway',
                transport: 'websocket',
                url: 'ws://127.0.0.1:8080/alpha',
            },
            {
                environmentId: 'staging',
                id: 'beta',
                live: false,
                name: 'Billing',
                transport: 'websocket',
                url: 'ws://127.0.0.1:8080/beta',
            },
        ]);
    });

    it('hands a live connection the template and the item it came from', async () => {
        const open = vi.spyOn(asyncBridge.ws, 'open');
        const send = vi.spyOn(asyncBridge.ws, 'send');

        connectionsStore.getState().setConnectionState('alpha', 'open');
        await connectionOutbound().send('alpha', FRAME);

        expect(open).not.toHaveBeenCalled();
        expect(send).toHaveBeenCalledWith({
            connectionId: 'alpha',
            event: 'Pedido creado',
            origin: 'Pedido creado',
            itemPath: null,
            template: '{ "id": "{{pedidoId}}" }',
            workspaceId: 'events',
        });
    });

    /**
     * A Socket.IO connection emits named events, and main refuses an emission with no name. The
     * frame says which one, apart from the item the timeline signs it with.
     */
    it('emits it as the event the frame names, signed with the item', async () => {
        const send = vi.spyOn(asyncBridge.ws, 'send');

        connectionsStore.getState().setConnectionState('alpha', 'open');
        await connectionOutbound().send('alpha', { ...FRAME, event: 'order:created' });

        expect(send).toHaveBeenCalledWith(
            expect.objectContaining({ event: 'order:created', origin: 'Pedido creado' }),
        );
    });

    it('hands the mark of a frame written as JSON to the send, and none otherwise', async () => {
        const send = vi.spyOn(asyncBridge.ws, 'send');

        connectionsStore.getState().setConnectionState('alpha', 'open');
        await connectionOutbound().send('alpha', { ...FRAME, asJson: true });
        await connectionOutbound().send('alpha', { ...FRAME, asJson: false });

        expect(send).toHaveBeenNthCalledWith(1, expect.objectContaining({ asJson: true }));
        expect(send.mock.calls[1]?.[0]).not.toHaveProperty('asJson');
    });

    /** Choosing a connection that is down is choosing to open it: the send follows the socket. */
    it('opens a connection that is down before sending through it', async () => {
        const open = vi.spyOn(asyncBridge.ws, 'open');
        const send = vi.spyOn(asyncBridge.ws, 'send');

        await connectionOutbound().send('beta', FRAME);

        expect(open).toHaveBeenCalledWith(
            expect.objectContaining({ connectionId: 'beta', environmentId: 'staging' }),
        );
        expect(send).toHaveBeenCalledWith(expect.objectContaining({ connectionId: 'beta' }));
    });

    /** A live socket with no tab is one nobody can see or close. */
    it('gives a connection with no tab one in front, and leaves one that has it where it is', async () => {
        const shown = (): string | null => selectActiveTabId(shellStore.getState());

        connectionsStore.getState().setConnectionState('alpha', 'open');
        await connectionOutbound().send('alpha', FRAME);

        expect(shown()).toBe('alpha');

        await connectionOutbound().send('beta', FRAME);

        expect(shown()).toBe('beta');

        await connectionOutbound().send('alpha', FRAME);

        expect(shown()).toBe('beta');
    });

    it('sends nothing when the socket refused to come up', async () => {
        const send = vi.spyOn(asyncBridge.ws, 'send');

        vi.spyOn(asyncBridge.ws, 'open').mockResolvedValue(failure('ws-open-failed', 'refused'));
        await connectionOutbound().send('beta', FRAME);

        expect(send).not.toHaveBeenCalled();
        expect(connectionsStore.getState().faults['beta']?.code).toBe('ws-open-failed');
    });

    it('sends nothing through a connection this workspace does not have', async () => {
        const send = vi.spyOn(asyncBridge.ws, 'send');

        await connectionOutbound().send('gamma', FRAME);

        expect(send).not.toHaveBeenCalled();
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

    it('opens a connection that is down before it starts an operation through it', async () => {
        const open = vi.spyOn(asyncBridge.ws, 'open');
        const start = vi.spyOn(asyncBridge.ws, 'operationStart').mockResolvedValue(success({}));

        expect(await connectionOutbound().startOperation('beta', OPERATION)).toBe(true);
        expect(open).toHaveBeenCalledWith(expect.objectContaining({ connectionId: 'beta' }));
        expect(start).toHaveBeenCalledWith(expect.objectContaining({ connectionId: 'beta' }));
    });

    it('starts no operation when the socket refused to come up, or the connection is not here', async () => {
        const start = vi.spyOn(asyncBridge.ws, 'operationStart');

        vi.spyOn(asyncBridge.ws, 'open').mockResolvedValue(failure('ws-open-failed', 'refused'));

        expect(await connectionOutbound().startOperation('beta', OPERATION)).toBe(false);
        expect(await connectionOutbound().startOperation('gamma', OPERATION)).toBe(false);
        expect(start).not.toHaveBeenCalled();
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
            environmentId: null,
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
