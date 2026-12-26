import { collectionStore } from '@mandor/collections';
import { ROOT_GROUP_ID, success } from '@mandor/ipc';
import type { CollectionNode } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import {
    composerEventsStore,
    socketIoComposerStore,
} from '../../../src/renderer/events/composer-events-store.js';
import { deliverToNewConnection } from '../../../src/renderer/outbound/deliver-to-new-connection.js';
import { operationComposerStore } from '../../../src/renderer/operation-composer/operation-composer-store.js';
import type { OutboundPort, OutboundTarget } from '../../../src/renderer/outbound/outbound-port.js';
import { registerOutboundPort } from '../../../src/renderer/outbound/outbound-registry.js';

const RESOURCE = 'mandor://local/events/item/operation/tick';

const NODES: CollectionNode[] = [
    {
        children: [
            { itemKind: 'operation', kind: 'item', name: 'tick', path: 'operation/tick', tags: [] },
        ],
        kind: 'folder',
        name: 'operation',
        path: 'operation',
    },
];

const DELIVERY = {
    connectionName: 'New connection',
    kind: 'operation' as const,
    name: 'tick',
    notify: () => undefined,
    resource: RESOURCE,
    transport: 'graphql' as const,
};

const MADE: OutboundTarget = {
    id: 'nueva',
    live: false,
    name: 'New connection',
    transport: 'graphql',
    url: 'ws://host',
};

let release: () => void = () => undefined;

function portMaking(target: OutboundTarget | null): {
    create: ReturnType<typeof vi.fn>;
    port: OutboundPort;
} {
    const create = vi.fn().mockResolvedValue(target);

    return {
        create,
        port: {
            createTarget: create,
            open: () => undefined,
            startOperation: () => Promise.resolve(true),
            subscribe: () => () => undefined,
            targets: () => (target === null ? [] : [target]),
        },
    };
}

beforeEach(() => {
    vi.restoreAllMocks();
    shellStore.getState().reset();
    collectionStore.getState().setNodes(NODES);
    operationComposerStore.getState().reset();
    composerEventsStore.getState().reset();
    socketIoComposerStore.getState().reset();
    vi.spyOn(asyncBridge.collections, 'readItem').mockResolvedValue(
        success({
            graphql: { query: 'subscription Tick { tick }', variables: '' },
            kind: 'operation',
            name: 'tick',
        }),
    );
});

afterEach(() => {
    release();
    release = () => undefined;
    operationComposerStore.getState().reset();
    shellStore.getState().reset();
});

describe('taking an item to a connection that was just made', () => {
    it('makes a connection of the transport asked for, with the name it is told', async () => {
        const { create, port } = portMaking(MADE);

        release = registerOutboundPort(port);
        await deliverToNewConnection(DELIVERY);

        expect(create).toHaveBeenCalledWith('graphql', 'New connection', expect.any(Function));
    });

    /** A connection just made has no url: the operation waits in its composer, never sent. */
    it('mounts the item on the connection it made', async () => {
        const { port } = portMaking(MADE);

        shellStore
            .getState()
            .openTab(ROOT_GROUP_ID, { id: 'nueva', kind: 'connection', resource: 'mandor://x' });
        release = registerOutboundPort(port);

        await deliverToNewConnection(DELIVERY);

        await vi.waitFor(() => {
            expect(operationComposerStore.getState().byConnection['nueva']?.resource).toBe(
                RESOURCE,
            );
        });
    });

    it('mounts a message on the connection made for it', async () => {
        const { create, port } = portMaking({ ...MADE, transport: 'socketio' });

        vi.mocked(asyncBridge.collections.readItem).mockResolvedValue(
            success({ kind: 'socketio', name: 'tick', payload: 'hola', payloadType: 'json' }),
        );

        shellStore
            .getState()
            .openTab(ROOT_GROUP_ID, { id: 'nueva', kind: 'connection', resource: 'mandor://x' });
        release = registerOutboundPort(port);

        await deliverToNewConnection({ ...DELIVERY, kind: 'socketio', transport: 'socketio' });

        expect(create).toHaveBeenCalledWith('socketio', 'New connection', expect.any(Function));
        expect(socketIoComposerStore.getState().byConnection['nueva']?.eventResource).toBe(
            RESOURCE,
        );
    });

    it('lays nothing when the connection could not be made', async () => {
        const { port } = portMaking(null);

        release = registerOutboundPort(port);
        await deliverToNewConnection(DELIVERY);

        expect(operationComposerStore.getState().byConnection).toEqual({});
    });

    it('lays nothing without a port', async () => {
        await deliverToNewConnection(DELIVERY);

        expect(operationComposerStore.getState().byConnection).toEqual({});
    });
});
