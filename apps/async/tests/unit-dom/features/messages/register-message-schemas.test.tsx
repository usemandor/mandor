import { collectionStore, itemResource } from '@mandor/collections';
import { ROOT_GROUP_ID, success } from '@mandor/ipc';
import type { FakeBridge } from '@mandor/ipc/testing';
import { MESSAGE_ITEM_KIND, SOCKETIO_MESSAGE_ITEM_KIND, type CollectionNode } from '@mandor/schema';
import { bridge, originName, shellStore } from '@mandor/shell';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { inboundSchemas } from '../../../../src/renderer/activity/inbound-schema.js';
import { asyncBridge } from '../../../../src/renderer/app/async-bridge.js';
import type { HeldMessage } from '../../../../src/renderer/features/messages/lib/held-message.js';
import { registerMessageSchemas } from '../../../../src/renderer/features/messages/lib/register-message-schemas.js';
import { messagesStore } from '../../../../src/renderer/features/messages/index.js';

const PEDIDO: CollectionNode = {
    kind: 'item',
    itemKind: MESSAGE_ITEM_KIND,
    name: 'Pedido creado',
    path: 'pedido-creado',
    tags: [],
};

const ORDER: CollectionNode = {
    kind: 'item',
    itemKind: SOCKETIO_MESSAGE_ITEM_KIND,
    name: 'order:created',
    path: 'order-created',
    tags: [],
};
const RENAMED: CollectionNode = {
    ...ORDER,
    name: 'Order paid',
    path: 'order-paid',
};

afterEach(() => {
    vi.restoreAllMocks();
});

function register(): () => void {
    collectionStore.getState().reset();
    collectionStore.getState().setNodes([PEDIDO, ORDER, RENAMED]);
    messagesStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
    held('pedido-creado', {
        kind: 'message',
        name: 'Pedido creado',
        channel: 'pedidos.creado',
        schema: '{"type": "object"}',
    });
    held('order-created', {
        kind: 'socketio',
        name: 'order:created',
        schema: '{"type": "array"}',
    });
    held('order-paid', {
        kind: 'socketio',
        name: 'Order paid',
        event: 'order:paid',
        schema: '{"type": "string"}',
    });

    return registerMessageSchemas();
}

function held(path: string, message: Partial<HeldMessage> & Pick<HeldMessage, 'kind' | 'name'>) {
    messagesStore.getState().setMessage(itemResource(originName(), 'events', path), {
        payload: '',
        payloadType: 'json',
        ...message,
    });
}

/** The file of one message of the workspace in front changed without the window. */
function changedOnDisk(path: string): void {
    (bridge as FakeBridge).emitRepoChanged({
        changes: [{ area: 'collections', workspaceId: 'events', path }],
    });
}

/** Leaves the message of `pedidos.creado` unread, its read answering when the test says. */
function unreadPedido(): () => void {
    let release: () => void = () => undefined;

    vi.spyOn(asyncBridge.collections, 'readItem').mockImplementationOnce(
        () =>
            new Promise((resolve) => {
                release = () => {
                    resolve(
                        success({
                            channel: 'pedidos.creado',
                            kind: MESSAGE_ITEM_KIND,
                            name: 'Pedido creado',
                            payload: '',
                            schema: '{"type": "object"}',
                        }),
                    );
                };
            }),
    );
    messagesStore.getState().forget(itemResource(originName(), 'events', 'pedido-creado'));

    return () => {
        release();
    };
}

describe('the inbound schemas of the messages feature', () => {
    it('answers every frame of a channel whose message is still being read', async () => {
        const off = register();
        const release = unreadPedido();
        const provider = inboundSchemas();
        const frames = [1, 2, 3].map(async () =>
            provider?.schemaForChannel('pedidos.creado', 'message'),
        );

        release();

        await expect(Promise.all(frames)).resolves.toEqual(
            Array.from({ length: 3 }, () => '{"type": "object"}'),
        );

        off();
    });

    it('remembers no silence when the tree changed during the reads', async () => {
        const off = register();
        const release = unreadPedido();
        const provider = inboundSchemas();
        const early = provider?.schemaForChannel('otros', 'message');

        collectionStore.getState().setNodes([PEDIDO, { ...PEDIDO, path: 'otro' }]);
        held('otro', { kind: 'message', name: 'otro', channel: 'otros', schema: '{}' });
        messagesStore.getState().forget(itemResource(originName(), 'events', 'otro'));
        vi.spyOn(asyncBridge.collections, 'readItem').mockResolvedValue(
            success({
                channel: 'otros',
                kind: MESSAGE_ITEM_KIND,
                name: 'otro',
                payload: '',
                schema: '{}',
            }),
        );
        release();

        await expect(early).resolves.toBeUndefined();
        await expect(provider?.schemaForChannel('otros', 'message')).resolves.toBe('{}');

        off();
    });

    it.each([
        ['the channel of a WebSocket message', 'pedidos.creado', 'message', '{"type": "object"}'],
        ['a Socket.IO event that is the name', 'order:created', 'socketio', '{"type": "array"}'],
        ['a Socket.IO event of its own', 'order:paid', 'socketio', '{"type": "string"}'],
    ] as const)('answers for %s', async (_case, channel, kind, schema) => {
        const off = register();

        await expect(inboundSchemas()?.schemaForChannel(channel, kind)).resolves.toBe(schema);

        off();
    });

    it.each([
        ['a channel read as an event', 'pedidos.creado', 'socketio'],
        ['an event read as a channel', 'order:created', 'message'],
        ['the name of a message that names another event', 'Order paid', 'socketio'],
    ] as const)('answers silence for %s', async (_case, channel, kind) => {
        const off = register();

        await expect(inboundSchemas()?.schemaForChannel(channel, kind)).resolves.toBeUndefined();

        off();
    });

    it('asks the message the server sends before the one of the client', async () => {
        const off = register();

        collectionStore
            .getState()
            .setNodes([PEDIDO, { ...PEDIDO, path: 'llega', direction: 'incoming' }]);
        held('llega', {
            kind: 'message',
            name: 'Llega',
            channel: 'pedidos.creado',
            schema: '{"type": "null"}',
        });

        const asked = [1, 2].map(async () =>
            inboundSchemas()?.schemaForChannel('pedidos.creado', 'message'),
        );

        await expect(Promise.all(asked)).resolves.toEqual(['{"type": "null"}', '{"type": "null"}']);
        await expect(inboundSchemas()?.schemaForChannel('pedidos.creado', 'message')).resolves.toBe(
            '{"type": "null"}',
        );

        off();
    });

    /** What was read in one workspace stays held, and says nothing about another. */
    it('answers only with the messages of the workspace in front', async () => {
        const off = register();
        const provider = inboundSchemas();

        await expect(provider?.schemaForChannel('pedidos.creado', 'message')).resolves.toBe(
            '{"type": "object"}',
        );

        shellStore.setState({ activeWorkspaceId: 'compras' });
        collectionStore.getState().setNodes([]);

        await expect(
            provider?.schemaForChannel('pedidos.creado', 'message'),
        ).resolves.toBeUndefined();

        shellStore.setState({ activeWorkspaceId: 'events' });

        await expect(provider?.schemaForChannel('pedidos.creado', 'message')).resolves.toBe(
            '{"type": "object"}',
        );

        off();
    });

    /** A sync or the command line rewrites a file the window only read to judge what arrives. */
    it.each([
        ['a new schema for its channel', 'pedidos.creado', '{"type": "string"}'],
        ['a channel nobody answered for before', 'pedidos.pagado', '{"type": "string"}'],
    ])('reads again a message that changed on disk: %s', async (_case, channel, schema) => {
        const off = register();
        const provider = inboundSchemas();

        await provider?.schemaForChannel('pedidos.creado', 'message');
        await provider?.schemaForChannel('pedidos.pagado', 'message');
        vi.spyOn(asyncBridge.collections, 'readItem').mockResolvedValue(
            success({
                channel,
                kind: MESSAGE_ITEM_KIND,
                name: 'Pedido creado',
                payload: '',
                schema,
            }),
        );
        changedOnDisk('pedido-creado');

        await expect(provider?.schemaForChannel(channel, 'message')).resolves.toBe(schema);

        off();
    });

    /** A tab showing it is not left empty: it is read again in place. */
    it('reads again in place a message some tab shows', async () => {
        const off = register();
        const resource = itemResource(originName(), 'events', 'pedido-creado');

        shellStore.getState().openTab(ROOT_GROUP_ID, { id: 'pedido', kind: 'item', resource });
        vi.spyOn(asyncBridge.collections, 'readItem').mockResolvedValue(
            success({
                channel: 'pedidos.creado',
                kind: MESSAGE_ITEM_KIND,
                name: 'Pedido creado',
                payload: 'del disco',
            }),
        );
        changedOnDisk('pedido-creado');

        await vi.waitFor(() => {
            expect(messagesStore.getState().messages[resource]?.payload).toBe('del disco');
        });

        off();
    });

    /** Silence is remembered until something that could answer it appears. */
    it('asks again for what had no answer once the tree changes', async () => {
        const off = register();
        const provider = inboundSchemas();

        await expect(provider?.schemaForChannel('otros', 'message')).resolves.toBeUndefined();

        collectionStore.getState().setNodes([PEDIDO, { ...PEDIDO, path: 'otro' }]);
        held('otro', { kind: 'message', name: 'otro', channel: 'otros', schema: '{}' });
        messagesStore.getState().forget(itemResource(originName(), 'events', 'pedido-creado'));
        held('pedido-creado', { kind: 'message', name: 'Pedido creado' });

        await expect(provider?.schemaForChannel('otros', 'message')).resolves.toBe('{}');

        off();
    });
});
